"""Business logic service for site audits and material calculations."""


class AuditsService:
    """Coordinates image audits, AI analysis delegation, and material consumption."""

    def ping(self) -> str:
        """Confirm audits service module is wired."""
        return "audits"
