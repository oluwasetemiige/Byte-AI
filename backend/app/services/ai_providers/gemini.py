
import httpx
from typing import Optional

from .base import BaseAIProvider, AIResponse


class GeminiProvider(BaseAIProvider):
    provider_name = "gemini"

    API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
    ) -> AIResponse:

        if not self.is_available:
            raise RuntimeError("Gemini API key is not configured.")

        contents = [
            {
                "role": "user",
                "parts": [{"text": prompt}],
            }
        ]

        payload = {
            "contents": contents,
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
            },
        }

        if system_prompt:
            payload["systemInstruction"] = {
                "parts": [{"text": system_prompt}]
            }

        url = self.API_URL.format(model=self.model)

        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                url,
                params={"key": self.api_key},
                json=payload,
            )

            response.raise_for_status()
            data = response.json()

        candidates = data.get("candidates", [])

        if not candidates:
            raise RuntimeError("Gemini returned an empty response.")

        parts = candidates[0].get("content", {}).get("parts", [])

        generated_text = "\n".join(
            part.get("text", "")
            for part in parts
            if part.get("text")
        ).strip()

        if not generated_text:
            raise RuntimeError("Gemini returned no text.")

        usage = data.get("usageMetadata", {})

        return AIResponse(
            text=generated_text,
            provider=self.provider_name,
            model=self.model,
            input_tokens=usage.get("promptTokenCount"),
            output_tokens=usage.get("candidatesTokenCount"),
        )
