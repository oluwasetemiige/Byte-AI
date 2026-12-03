# BYTE AI API — Phase 1

Base URL: `http://127.0.0.1:8000/api/v1`

Protected endpoints require `Authorization: Bearer <supabase_access_token>`.

## System
- `GET /health` — service health.

## Profile
- `GET /profile` — current user's profile and preferences.
- `PATCH /profile` — update full name and learning preferences.

Example:
```json
{
  "full_name": "Ada Learner",
  "learning_interests": ["Climate Science", "Mathematics"],
  "preferred_learning_style": "visual"
}
```

## Folders
- `GET /folders` — list current user's folders.
- `POST /folders` — create folder.
- `DELETE /folders/{folder_id}` — delete folder.

Create body:
```json
{ "name": "Climate Science" }
```
