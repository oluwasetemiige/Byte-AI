import asyncio
import httpx

async def main():
    for trust_env in (True, False):
        try:
            async with httpx.AsyncClient(
                timeout=20,
                trust_env=trust_env,
            ) as client:
                response = await client.get(
                    "https://jajsrgluwnurrmrcqikx.supabase.co/storage/v1/bucket"
                )

                print(f"trust_env={trust_env}")
                print("Status:", response.status_code)
                print("Response:", response.text[:200])

        except Exception as error:
            print(f"trust_env={trust_env}")
            print(type(error).__name__, str(error))

asyncio.run(main())