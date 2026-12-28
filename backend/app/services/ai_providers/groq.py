
import httpx
from typing import Optional

from .base import BaseAIProvider, AIResponse


class GroqProvider(BaseAIProvider):
    provider_name = "groq"

    API_URL = "https://api.groq.com/openai/v1/chat/completions"

    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
    ) -> AIResponse:

        if not self.is_available:
            raise RuntimeError("Groq API key is not configured.")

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

            # Display Groq's actual error instead of a generic HTTP error.
            if response.is_error:
                try:
                    error_data = response.json()
                    error_info = error_data.get("error", {})

                    if isinstance(error_info, dict):
                        error_message = error_info.get(
                            "message", response.text
                        )
                    else:
                        error_message = str(error_info)

                except Exception:
                    error_message = response.text

                raise RuntimeError(
                    f"Groq API returned HTTP {response.status_code}: "
                    f"{error_message}"
                )

            data = response.json()

        choices = data.get("choices", [])

        if not choices:
            raise RuntimeError("Groq returned an empty response.")

        message = choices[0].get("message", {})
        generated_text = message.get("content", "")

        if not generated_text or not generated_text.strip():
            raise RuntimeError("Groq returned no generated text.")

        usage = data.get("usage", {})

        return AIResponse(
            text=generated_text.strip(),
            provider=self.provider_name,
            model=self.model,
            input_tokens=usage.get("prompt_tokens"),
            output_tokens=usage.get("completion_tokens"),
        )
