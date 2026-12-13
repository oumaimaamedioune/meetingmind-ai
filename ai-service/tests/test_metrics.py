import pytest

from evaluation.evaluate import DATASET_DIR, run
from evaluation.metrics import aggregate, evaluate_case, jaccard, match_items, score


def test_jaccard_overlap():
    assert jaccard("écrire les tests", "Écrire les tests de l'API") == pytest.approx(3 / 6)
    assert jaccard("", "abc") == 0.0
    assert jaccard("budget", "recrutement") == 0.0


def test_match_items_is_one_to_one():
    predicted = ["écrire les tests", "écrire les tests automatiques", "réserver une salle"]
    gold = ["écrire les tests automatiques"]
    assert match_items(predicted, gold) == [(1, 0)]  # le meilleur score gagne, l'autre reste sans paire


def test_score_perfect_and_empty_cases():
    assert score(0, 0, 0).f1 == 1.0
    assert score(0, 3, 0).precision == 0.0
    assert score(0, 0, 3).recall == 0.0
    assert score(2, 4, 2).f1 == pytest.approx(0.667, abs=0.001)


PREDICTED = {
    "decisions": [{"texte": "lancer la démo en janvier", "extrait": "x"}],
    "taches": [
        {"description": "écrire les tests", "responsable": "Salma", "echeance": "2026-12-11", "extrait": "x"},
        {"description": "acheter un serveur", "responsable": None, "echeance": None, "extrait": "x"},
    ],
}
REFERENCE = {
    "decisions": ["lancer la démo en janvier"],
    "taches": [
        {"description": "écrire les tests", "responsable": "Salma", "echeance": "2026-12-12"},
        {"description": "préparer la présentation", "responsable": None, "echeance": None},
    ],
}


def test_evaluate_case_counts_matches_and_field_accuracy():
    result = evaluate_case(PREDICTED, REFERENCE)
    assert result["taches"]["precision"] == 0.5
    assert result["taches"]["recall"] == 0.5
    assert result["decisions"]["f1"] == 1.0
    assert result["exactitude_responsable"] == 1.0
    assert result["exactitude_echeance"] == 0.0  # une date différente d'un jour


def test_aggregate_sums_counts_across_meetings():
    results = [evaluate_case(PREDICTED, REFERENCE), evaluate_case(PREDICTED, REFERENCE)]
    metrics = aggregate(results)
    assert metrics["taches_precision"] == 0.5
    assert metrics["decisions_f1"] == 1.0
    assert (
        aggregate([evaluate_case({"decisions": [], "taches": []}, {"decisions": [], "taches": []})])[
            "exactitude_responsable"
        ]
        == 0.0
    )


async def test_run_on_bundled_dataset_with_fake_backend():
    report = await run("fake", DATASET_DIR)
    assert report["metrics"]["reunions_evaluees"] == 2
    assert report["metrics"]["taches_f1"] == 1.0
    assert report["metrics"]["taux_elements_rejetes"] == 0.0


async def test_run_without_dataset_stops(tmp_path):
    with pytest.raises(SystemExit):
        await run("fake", tmp_path)


pytestmark = pytest.mark.anyio
