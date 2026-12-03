from pydantic import BaseModel, Field


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    learning_interests: list[str] = Field(default_factory=list, max_length=20)
    preferred_learning_style: str | None = Field(default=None, max_length=40)


class FolderCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
