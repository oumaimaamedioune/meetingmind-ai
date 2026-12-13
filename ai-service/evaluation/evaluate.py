"""Évalue la qualité de l'extraction sur des réunions annotées à la main.

Usage (depuis le dossier ai-service) :
    python -m evaluation.evaluate                       # IA simulée, hors ligne
    python -m evaluation.evaluate --backend gemini      # vrai Gemini (GEMINI_API_KEY requis)
    python -m evaluation.evaluate --backend gemini --mlflow   # + suivi des essais dans MLflow

Chaque fichier de evaluation/dataset/*.json contient la transcription et la référence :
    {"id": "...", "date_reunion": "AAAA-MM-JJ", "transcription": "...",
     "reference": {"decisions": ["..."], "taches": [{"description": "...", "responsable": "..."|null,
                                                      "echeance": "AAAA-MM-JJ"|null}]}}
"""

import argparse
import asyncio
import hashlib
import json
import os
import statistics
from pathlib import Path

from app.config import Settings
from app.llm import build_llm
from app.pipeline import analyze_text
from app.prompts import ANALYSIS_SYSTEM
from evaluation.metrics import aggregate, evaluate_case

DATASET_DIR = Path(__file__).parent / "dataset"
RESULTS_DIR = Path(__file__).parent / "results"


async def run(backend: str, dataset_dir: Path) -> dict:
    settings = Settings(
        _env_file=None,
        llm_backend=backend,
        gemini_api_key=os.environ.get("GEMINI_API_KEY", ""),
        gemini_model=os.environ.get("GEMINI_MODEL", Settings.model_fields["gemini_model"].default),
        require_auth=False,
    )
    llm = build_llm(settings)

    cases, latencies, kept, rejected, owners_removed = [], [], 0, 0, 0
    for path in sorted(dataset_dir.glob("*.json")):
        case = json.loads(path.read_text(encoding="utf-8"))
        response = await analyze_text(case["transcription"], llm, settings, case.get("date_reunion"))
        body = response.model_dump()

        result = evaluate_case(body["analyse"], case["reference"])
        result["id"] = case["id"]
        cases.append(result)

        latencies.append(body["metriques"]["duree_analyse_ms"])
        kept += len(body["analyse"]["taches"]) + len(body["analyse"]["decisions"])
        rejected += body["elements_rejetes"]
        owners_removed += sum(w.startswith("Responsable") for w in body["avertissements"])

    if not cases:
        raise SystemExit(f"Aucune réunion annotée trouvée dans {dataset_dir}")

    metrics = aggregate(cases)
    proposed = kept + rejected
    metrics["taux_elements_rejetes"] = round(rejected / proposed, 3) if proposed else 0.0
    metrics["responsables_retires"] = owners_removed
    metrics["latence_analyse_ms_moyenne"] = round(statistics.mean(latencies), 1)
    metrics["reunions_evaluees"] = len(cases)

    return {
        "backend": backend,
        "model": settings.gemini_model if backend == "gemini" else "regles-simples",
        "prompt_sha1": hashlib.sha1(ANALYSIS_SYSTEM.encode()).hexdigest()[:10],  # noqa: S324 - simple empreinte
        "metrics": metrics,
        "cases": [{k: v for k, v in c.items() if k != "_counts"} for c in cases],
    }


def log_to_mlflow(report: dict) -> None:
    try:
        import mlflow
    except ImportError:
        raise SystemExit("MLflow n'est pas installé : pip install mlflow") from None

    # Base SQLite locale (le stockage par fichiers est abandonné par MLflow).
    mlflow.set_tracking_uri(f"sqlite:///{Path(__file__).parent / 'mlflow.db'}")
    mlflow.set_experiment("meetingmind-extraction")
    with mlflow.start_run(run_name=f"{report['backend']}-{report['model']}"):
        mlflow.log_params(
            {"backend": report["backend"], "model": report["model"], "prompt_sha1": report["prompt_sha1"]}
        )
        mlflow.log_metrics({k: float(v) for k, v in report["metrics"].items()})


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--backend", choices=["fake", "gemini"], default="fake")
    parser.add_argument("--dataset", type=Path, default=DATASET_DIR)
    parser.add_argument("--mlflow", action="store_true", help="enregistrer l'essai dans MLflow")
    args = parser.parse_args()

    report = asyncio.run(run(args.backend, args.dataset))

    RESULTS_DIR.mkdir(exist_ok=True)
    out = RESULTS_DIR / f"{args.backend}.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Backend : {report['backend']} ({report['model']}), prompt {report['prompt_sha1']}")
    for key, value in report["metrics"].items():
        print(f"  {key:32s} {value}")
    print(f"Rapport détaillé : {out}")

    if args.mlflow:
        log_to_mlflow(report)
        print(
            "Essai enregistré. Pour le consulter : mlflow ui --backend-store-uri sqlite:///evaluation/mlflow.db"
        )


if __name__ == "__main__":
    main()
