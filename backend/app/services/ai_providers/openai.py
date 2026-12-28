
import httpx
from typing import Optional

from .base import BaseAIProvider, AIResponse


class OpenAIProvider(BaseAIProvider):
    provider_name = "openai"

    API_URL = "https://api.openai.com/v1/chat/completions"

    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
    ) -> AIResponse:

        if not self.is_available:
            raise RuntimeError("OpenAI API key is not configured.")

        messages = []

        if system_prompt:
            messages.append({
                "role": "system",
                "content": system_prompt,
            })

        messages.append({
            "role": "user",
            "content": prompt,
        })

        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                self.API_URL,
                headers=headers,
                json=payload,
            )

            response.raise_for_status()
            data = response.json()

        choices = data.get("choices", [])

        if not choices:
            raise RuntimeError("OpenAI returned an empty response.")

        generated_text = (
            choices[0].get("message", {}).get("content") or ""
        ).strip()

        if not generated_text:
            raise RuntimeError("OpenAI returned no text.")

        usage = data.get("usage", {})

        return AIResponse(
            text=generated_text,
            provider=self.provider_name,
            model=self.model,
            input_tokens=usage.get("prompt_tokens"),
            output_tokens=usage.get("completion_tokens"),
        )
