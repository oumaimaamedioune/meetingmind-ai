"""Mesures de qualité de l'extraction : précision, rappel, F1 et exactitude des champs.

Équivalents, pour notre projet de texte, des mesures de la vision par ordinateur
(précision/rappel comme le mAP, appariement par recouvrement comme l'IoU).
"""

from dataclasses import dataclass

from app.guards import normalize

MATCH_THRESHOLD = 0.5


def jaccard(a: str, b: str) -> float:
    """Recouvrement de mots entre deux textes (0 à 1), comme un IoU sur des ensembles de mots."""
    set_a, set_b = set(normalize(a).split()), set(normalize(b).split())
    if not set_a or not set_b:
        return 0.0
    return len(set_a & set_b) / len(set_a | set_b)


def match_items(
    predicted: list[str], gold: list[str], threshold: float = MATCH_THRESHOLD
) -> list[tuple[int, int]]:
    """Apparie chaque élément prédit à un élément de référence (un pour un, meilleurs scores d'abord)."""
    candidates = sorted(
        (
            (jaccard(p, g), i, j)
            for i, p in enumerate(predicted)
            for j, g in enumerate(gold)
            if jaccard(p, g) >= threshold
        ),
        reverse=True,
    )
    used_pred: set[int] = set()
    used_gold: set[int] = set()
    pairs: list[tuple[int, int]] = []
    for _, i, j in candidates:
        if i not in used_pred and j not in used_gold:
            used_pred.add(i)
            used_gold.add(j)
            pairs.append((i, j))
    return pairs


@dataclass
class Score:
    precision: float
    recall: float
    f1: float


def score(matched: int, predicted: int, gold: int) -> Score:
    # Rien à trouver et rien trouvé : résultat parfait.
    if predicted == 0 and gold == 0:
        return Score(1.0, 1.0, 1.0)
    precision = matched / predicted if predicted else 0.0
    recall = matched / gold if gold else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return Score(round(precision, 3), round(recall, 3), round(f1, 3))


def _same(a: str | None, b: str | None) -> bool:
    return normalize(a or "") == normalize(b or "")


def evaluate_case(predicted: dict, gold: dict) -> dict:
    """Compare une analyse (format de l'API) à la référence annotée à la main."""
    pred_tasks = predicted["taches"]
    gold_tasks = gold["taches"]
    task_pairs = match_items([t["description"] for t in pred_tasks], [t["description"] for t in gold_tasks])

    decision_pairs = match_items(
        [d["texte"] for d in predicted["decisions"]],
        [d["texte"] if isinstance(d, dict) else d for d in gold["decisions"]],
    )

    owners_ok = sum(
        _same(pred_tasks[i]["responsable"], gold_tasks[j].get("responsable")) for i, j in task_pairs
    )
    dues_ok = sum(_same(pred_tasks[i]["echeance"], gold_tasks[j].get("echeance")) for i, j in task_pairs)

    return {
        "taches": score(len(task_pairs), len(pred_tasks), len(gold_tasks)).__dict__,
        "decisions": score(len(decision_pairs), len(predicted["decisions"]), len(gold["decisions"])).__dict__,
        "exactitude_responsable": round(owners_ok / len(task_pairs), 3) if task_pairs else None,
        "exactitude_echeance": round(dues_ok / len(task_pairs), 3) if task_pairs else None,
        "_counts": {
            "taches_ok": len(task_pairs),
            "taches_predites": len(pred_tasks),
            "taches_reference": len(gold_tasks),
            "decisions_ok": len(decision_pairs),
            "decisions_predites": len(predicted["decisions"]),
            "decisions_reference": len(gold["decisions"]),
            "responsables_ok": owners_ok,
            "echeances_ok": dues_ok,
        },
    }


def aggregate(case_results: list[dict]) -> dict:
    """Mesures globales : les comptes de toutes les réunions sont additionnés (micro-moyenne)."""
    total: dict[str, int] = {}
    for result in case_results:
        for key, value in result["_counts"].items():
            total[key] = total.get(key, 0) + value

    tasks = score(
        total.get("taches_ok", 0), total.get("taches_predites", 0), total.get("taches_reference", 0)
    )
    decisions = score(
        total.get("decisions_ok", 0), total.get("decisions_predites", 0), total.get("decisions_reference", 0)
    )
    matched = total.get("taches_ok", 0)
    return {
        "taches_precision": tasks.precision,
        "taches_rappel": tasks.recall,
        "taches_f1": tasks.f1,
        "decisions_precision": decisions.precision,
        "decisions_rappel": decisions.recall,
        "decisions_f1": decisions.f1,
        "exactitude_responsable": round(total.get("responsables_ok", 0) / matched, 3) if matched else 0.0,
        "exactitude_echeance": round(total.get("echeances_ok", 0) / matched, 3) if matched else 0.0,
    }
