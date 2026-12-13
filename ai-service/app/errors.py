"""Erreurs métier converties en réponses HTTP avec un message lisible."""


class ApiError(Exception):
    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


class MediaError(Exception):
    """Fichier audio ou vidéo illisible ou inutilisable."""


class LLMError(Exception):
    """Le service d'IA a échoué ou renvoyé une réponse inutilisable."""
