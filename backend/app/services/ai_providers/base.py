
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional


@dataclass
class AIResponse:
    text: str
    provider: str
    model: str
    input_tokens: Optional[int] = None
    output_tokens: Optional[int] = None


class BaseAIProvider(ABC):
    """
    Common interface for all BYTE AI providers.
    """

    provider_name: str = "unknown"

    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model

    @property
    def is_available(self) -> bool:
        return bool(self.api_key)

    @abstractmethod
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
    ) -> AIResponse:
        """
        Generate an AI response.

        Every provider must implement this method.
        """
        raise NotImplementedError
