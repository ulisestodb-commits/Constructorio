"""Business logic service for projects and milestones."""


class ProjectsService:
    """Handles project lifecycle, milestone dependencies, and persistence."""

    def ping(self) -> str:
        """Confirm projects service module is wired."""
        return "projects"
