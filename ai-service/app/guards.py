
import re
import unicodedata
from dataclasses import dataclass, field
from datetime import date

from app.schemas import Analyse, Decision, Tache

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def normalize(text: str) -> str:
    """Minuscules, sans accents ni ponctuation, espaces réduits (garde toutes les écritures)."""
    decomposed = unicodedata.normalize("NFKD", text)
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    return re.sub(r"[\W_]+", " ", stripped.lower()).strip()


@dataclass
class Corpus:
    """Transcription préparée une seule fois pour toutes les vérifications."""

    norm: str
    words: list[str]
    vocabulary: set[str] = field(default_factory=set)
    lines: list[str] = field(default_factory=list)  # lignes normalisées (un passage par ligne)

    @classmethod
    def from_text(cls, transcript: str) -> "Corpus":
        norm = normalize(transcript)
        words = norm.split()
        lines = [n for n in (normalize(line) for line in transcript.splitlines()) if n]
        return cls(norm=norm, words=words, vocabulary=set(words), lines=lines)


def quote_is_grounded(quote: str, corpus: Corpus, threshold: float = 0.8) -> bool:
    """Vrai si l'extrait figure dans la transcription (tolère de petites différences)."""
    q = normalize(quote)
    if not q:
        return False
    if q in corpus.norm:
        return True

    q_words = q.split()
    if len(q_words) < 3:
        return False

    window = len(q_words) + max(3, len(q_words) // 3)
    step = max(1, window // 4)
    last_start = max(1, len(corpus.words) - window + 1)
    for start in range(0, last_start, step):
        chunk = set(corpus.words[start : start + window])
        overlap = sum(1 for w in q_words if w in chunk) / len(q_words)
        if overlap >= threshold:
            return True
    return False


def name_is_grounded(name: str, corpus: Corpus) -> bool:
    """Vrai si au moins un mot du nom (3 lettres ou plus) est prononcé dans la transcription."""
    tokens = [t for t in normalize(name).split() if len(t) >= 3]
    return any(t in corpus.vocabulary for t in tokens)


def _stems(text: str) -> set[str]:
    """Début des mots de 5 lettres ou plus : « occuper » et « occupes » partagent « occup »."""
    return {w[:5] for w in normalize(text).split() if len(w) >= 5}


def quote_supports_description(description: str, quote: str) -> bool:
    """Vrai si l'extrait parle bien de la tâche (au moins un mot significatif en commun).

    Évite qu'une phrase vraie mais sans rapport (« Oui, je m'en charge. ») serve de preuve
    à une tâche inventée.
    """
    wanted = _stems(description)
    return not wanted or bool(wanted & _stems(quote))


def owner_is_supported(name: str, quote: str, corpus: Corpus) -> bool:
    """Vrai si le nom est dans l'extrait, ou dans la ligne de transcription qui le contient.

    Un nom prononcé ailleurs dans la réunion ne suffit pas à désigner un responsable.
    """
    tokens = [t for t in normalize(name).split() if len(t) >= 3]
    if not tokens:
        return False
    q = normalize(quote)
    context = [q]
    context += [line for line in corpus.lines if q and q in line]
    return any(t in set(c.split()) for c in context for t in tokens)


def valid_iso_date(value: str) -> bool:
    if not _DATE_RE.match(value):
        return False
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        return False
    return 2000 <= parsed.year <= 2100


@dataclass
class GuardReport:
    analyse: Analyse
    warnings: list[str]
    rejected: int


def apply_guards(analyse: Analyse, transcript: str) -> GuardReport:
    corpus = Corpus.from_text(transcript)
    warnings: list[str] = []
    rejected = 0

    decisions: list[Decision] = []
    for decision in analyse.decisions:
        if quote_is_grounded(decision.extrait, corpus):
            decisions.append(decision)
        else:
            rejected += 1
            warnings.append(f"Décision rejetée (extrait absent de la transcription) : {decision.texte}")

    tasks: list[Tache] = []
    seen: set[str] = set()
    for task in analyse.taches:
        if not quote_is_grounded(task.extrait, corpus):
            rejected += 1
            warnings.append(f"Tâche rejetée (extrait absent de la transcription) : {task.description}")
            continue

        if not quote_supports_description(task.description, task.extrait):
            rejected += 1
            warnings.append(f"Tâche rejetée (l'extrait ne parle pas de cette tâche) : {task.description}")
            continue

        key = normalize(task.description)
        if key in seen:
            continue
        seen.add(key)

        owner = task.responsable.strip() if task.responsable else None
        if owner and not owner_is_supported(owner, task.extrait, corpus):
            warnings.append(
                f"Responsable « {owner} » non cité dans la phrase de la tâche : retiré ({task.description})."
            )
            owner = None

        due = task.echeance.strip() if task.echeance else None
        if due and not valid_iso_date(due):
            warnings.append(f"Échéance « {due} » invalide : retirée ({task.description}).")
            due = None

        tasks.append(task.model_copy(update={"responsable": owner or None, "echeance": due or None}))

    cleaned = Analyse(resume=analyse.resume.strip(), decisions=decisions, taches=tasks)
    return GuardReport(analyse=cleaned, warnings=warnings, rejected=rejected)
