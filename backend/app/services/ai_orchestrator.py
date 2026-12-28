
import logging
from typing import Optional

from app.config import get_settings
from app.services.ai_providers import (
    GeminiProvider,
    OpenAIProvider,
    GroqProvider,
)
from app.services.ai_providers.base import AIResponse


logger = logging.getLogger(__name__)


class AIOrchestrator:
    """
    BYTE Intelligence Engine.

    Automatically selects AI providers based on the requested task
    and switches to fallback providers when necessary.
    """

    TASK_ROUTING = {
        "tutoring": ["gemini", "openai", "groq"],
        "explanation": ["gemini", "openai", "groq"],
        "document_analysis": ["gemini", "openai", "groq"],
        "summarization": ["gemini", "groq", "openai"],
        "notes": ["gemini", "openai", "groq"],
        "flashcards": ["gemini", "groq", "openai"],
        "quiz": ["gemini", "groq", "openai"],
        "general": ["gemini", "groq", "openai"],
        "reasoning": ["openai", "gemini", "groq"],
        "coding": ["openai", "groq", "gemini"],
    }

    def __init__(self):
        self.settings = get_settings()

        self.providers = {
            "gemini": GeminiProvider(
                api_key=self.settings.gemini_api_key or "",
                model=self.settings.gemini_model,
            ),
            "openai": OpenAIProvider(
                api_key=self.settings.openai_api_key or "",
                model=self.settings.openai_model,
            ),
            "groq": GroqProvider(
                api_key=self.settings.groq_api_key or "",
                model=self.settings.groq_model,
            ),
        }

    def get_available_providers(self) -> list[str]:
        """Return providers with configured API keys."""

        return [
            name
            for name, provider in self.providers.items()
            if provider.is_available
        ]

    async def generate(
        self,
        prompt: str,
        task: str = "general",
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        provider_override: Optional[str] = None,
    ) -> AIResponse:
        """
        Generate a response using automatic provider routing.

        provider_override can be used later when users manually
        select an AI provider in BYTE AI settings.
        """

        if not prompt or not prompt.strip():
            raise ValueError("The AI prompt cannot be empty.")

        if provider_override:
            selected = provider_override.lower().strip()

            if selected not in self.providers:
                raise ValueError(
                    f"Unsupported AI provider: {selected}"
                )

            provider_order = [selected]

        else:
            provider_order = self.TASK_ROUTING.get(
                task.lower().strip(),
                self.TASK_ROUTING["general"],
            )

        available = [
            name
            for name in provider_order
            if self.providers[name].is_available
        ]

        if not available:
            raise RuntimeError(
                "No configured AI provider is available. "
                "Please add at least one AI API key to your backend .env file."
            )

        errors = []

        for provider_name in available:
            provider = self.providers[provider_name]

            try:
                logger.info(
                    "BYTE AI is using provider: %s for task: %s",
                    provider_name,
                    task,
                )

                result = await provider.generate(
                    prompt=prompt,
                    system_prompt=system_prompt,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )

                logger.info(
                    "BYTE AI successfully generated a response using %s",
                    provider_name,
                )

                return result

            except Exception as error:
                logger.warning(
                    "Provider %s failed: %s",
                    provider_name,
                    type(error).__name__,
                )

                errors.append(provider_name)

                if provider_override:
                    break

        if provider_override:
            raise RuntimeError(
                f"The selected AI provider '{provider_override}' "
                "could not complete the request."
            )

        raise RuntimeError(
            "All configured AI providers failed. "
            f"Providers attempted: {', '.join(errors)}"
        )


# Shared orchestrator instance
ai_engine = AIOrchestrator()
