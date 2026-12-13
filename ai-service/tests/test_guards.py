from app.guards import (
    Corpus,
    apply_guards,
    name_is_grounded,
    normalize,
    owner_is_supported,
    quote_is_grounded,
    quote_supports_description,
    valid_iso_date,
)
from app.schemas import Analyse, Decision, Tache

TRANSCRIPT = (
    "Sara : Nous avons décidé de lancer la démo le 15 janvier.\n"
    "Salma : Je dois écrire les tests avant vendredi.\n"
)


def make_task(**overrides) -> Tache:
    base = {
        "description": "Écrire les tests",
        "responsable": "Salma",
        "echeance": None,
        "extrait": "Je dois écrire les tests avant vendredi.",
    }
    return Tache(**{**base, **overrides})


def test_normalize_removes_accents_and_punctuation():
    assert normalize("  Décidé, À l'été !  ") == "decide a l ete"


def test_normalize_keeps_arabic_letters():
    assert normalize("مرحبا، سارة!") == "مرحبا سارة"


def test_quote_found_exactly_ignoring_case_and_accents():
    corpus = Corpus.from_text(TRANSCRIPT)
    assert quote_is_grounded("NOUS AVONS DECIDE de lancer la démo", corpus)


def test_quote_found_with_small_differences():
    corpus = Corpus.from_text(TRANSCRIPT)
    assert quote_is_grounded("Nous avons décidé de lancer la toute démo le 15 janvier", corpus)


def test_quote_not_found_is_rejected():
    corpus = Corpus.from_text(TRANSCRIPT)
    assert not quote_is_grounded("Le budget a été augmenté de dix pour cent", corpus)


def test_empty_or_too_short_quote_is_rejected():
    corpus = Corpus.from_text(TRANSCRIPT)
    assert not quote_is_grounded("", corpus)
    assert not quote_is_grounded("budget augmenté", corpus)


def test_name_grounded_with_partial_name():
    corpus = Corpus.from_text(TRANSCRIPT)
    assert name_is_grounded("Salma Idrissi", corpus)
    assert not name_is_grounded("Karim", corpus)
    assert not name_is_grounded("Al", corpus)


def test_valid_iso_date():
    assert valid_iso_date("2026-12-11")
    assert not valid_iso_date("2026-13-40")
    assert not valid_iso_date("11/12/2026")
    assert not valid_iso_date("1850-01-01")


def test_guards_reject_invented_items_and_clean_fields():
    analyse = Analyse(
        resume=" Résumé. ",
        decisions=[
            Decision(texte="Lancer la démo", extrait="Nous avons décidé de lancer la démo le 15 janvier."),
            Decision(texte="Doubler le budget", extrait="Le budget sera doublé dès demain matin."),
        ],
        taches=[
            make_task(),
            make_task(
                description="Écrire les tests unitaires",
                responsable="Karim",
                extrait="Je dois écrire les tests avant vendredi.",
            ),
            make_task(
                description="Écrire les tests", extrait="Je dois écrire les tests avant vendredi."
            ),  # doublon
            make_task(
                description="Acheter un serveur", extrait="Il faut acheter un nouveau serveur très cher."
            ),
            make_task(
                description="Écrire les tests de la démo",
                echeance="vendredi",
                extrait="Je dois écrire les tests avant vendredi.",
            ),
        ],
    )

    report = apply_guards(analyse, TRANSCRIPT)

    assert report.analyse.resume == "Résumé."
    assert [d.texte for d in report.analyse.decisions] == ["Lancer la démo"]
    assert report.rejected == 2  # une décision et une tâche inventées
    by_name = {t.description: t for t in report.analyse.taches}
    assert set(by_name) == {"Écrire les tests", "Écrire les tests unitaires", "Écrire les tests de la démo"}
    assert by_name["Écrire les tests unitaires"].responsable is None  # Karim n'est jamais cité
    assert by_name["Écrire les tests de la démo"].echeance is None  # date invalide
    assert by_name["Écrire les tests"].responsable == "Salma"
    assert len(report.warnings) == 4


def test_guards_keep_everything_when_grounded():
    analyse = Analyse(resume="R", decisions=[], taches=[make_task(echeance="2026-12-11")])
    report = apply_guards(analyse, TRANSCRIPT)
    assert report.rejected == 0
    assert report.warnings == []
    assert report.analyse.taches[0].echeance == "2026-12-11"


TESTS_SENTENCE = "Pour les tests, je dois écrire les tests automatiques de l'API avant le 11 décembre 2026."

# Cas réel observé : « Oui, je m'en charge. » a été utilisé comme preuve d'une tâche sans rapport.
VIDEO_TRANSCRIPT = (
    "Intervenant : " + TESTS_SENTENCE + "\n"
    "Sara : D'accord. Youssef, tu t'occupes du déploiement sur Vercel d'ici le 18 décembre 2026.\n"
    "Youssef : Oui, je m'en charge.\n"
    "Salma : Il faudrait penser à préparer la présentation, mais personne n'est désigné.\n"
)


def test_quote_must_talk_about_the_task():
    assert quote_supports_description("Préparer la présentation", "Il faudrait préparer la présentation.")
    assert quote_supports_description("S'occuper du déploiement", "Youssef, tu t'occupes du déploiement")
    assert not quote_supports_description("Préparer la présentation", "Oui, je m'en charge.")


def test_owner_must_be_named_in_the_task_sentence_or_its_line():
    corpus = Corpus.from_text(VIDEO_TRANSCRIPT)
    deploy = "Youssef, tu t'occupes du déploiement sur Vercel d'ici le 18 décembre 2026."
    assert owner_is_supported("Youssef", deploy, corpus)
    # le locuteur « Intervenant » n'est pas nommé : on ne devine pas que c'est Salma
    assert not owner_is_supported("Salma", TESTS_SENTENCE, corpus)
    # « Youssef » parle dans une autre ligne : insuffisant pour la tâche de présentation
    assert not owner_is_supported("Youssef", "Il faudrait penser à préparer la présentation", corpus)


def test_guards_reject_task_backed_by_an_unrelated_quote():
    analyse = Analyse(
        resume="R",
        decisions=[],
        taches=[
            Tache(
                description="Préparer la présentation",
                responsable="Youssef",
                echeance=None,
                extrait="Oui, je m'en charge.",
            ),
            Tache(
                description="Écrire les tests automatiques de l'API",
                responsable="Salma",
                echeance="2026-12-11",
                extrait=TESTS_SENTENCE,
            ),
        ],
    )
    report = apply_guards(analyse, VIDEO_TRANSCRIPT)
    assert report.rejected == 1
    kept = report.analyse.taches
    assert [t.description for t in kept] == ["Écrire les tests automatiques de l'API"]
    assert kept[0].responsable is None  # Salma n'est pas nommée dans cette ligne
    assert kept[0].echeance == "2026-12-11"
