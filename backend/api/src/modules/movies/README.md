# Movies API

Public catalog and admin CRUD for movies and genres. Public movie lookup accepts either a movie UUID or slug; the SPA uses UUIDs for `/movies/:id`, while the share page uses the slug.

## Endpoints

| Method           | Path                         | Access                                                            |
| ---------------- | ---------------------------- | ----------------------------------------------------------------- |
| `GET`            | `/api/v1/movies`             | Public, paginated; supports `q`, `genreId`, and `nowShowing=true` |
| `GET`            | `/api/v1/movies/:identifier` | Public published movie by UUID or slug                            |
| `GET`            | `/api/v1/genres`             | Public, paginated genre list                                      |
| `GET`            | `/api/v1/share/movies/:slug` | Public server-rendered share page and social metadata             |
| `GET/POST`       | `/api/v1/admin/movies`       | Admin list and create                                             |
| `GET/PUT/DELETE` | `/api/v1/admin/movies/:id`   | Admin read, update, and archive                                   |

`nowShowing=true` limits the list to movies with a future `on_sale` showtime; `false` selects movies without one. Public results remain limited to published movies. The home page uses this filter and the same paginated endpoint for search suggestions.

## Data

Movie fields are stored in `movies`; genre assignments use `movie_genres`, and genre names/slugs use `genres`. The public catalog also checks future `on_sale` records in `showtimes` when filtering movies currently showing. Schemas and OpenAPI registration are shared with `@cinema/shared`.

## Checks

Regenerate the OpenAPI document with `npm run openapi --workspace=@cinema/api`. API tests live in `backend/api/tests` and run with `npm test --workspace=@cinema/api`.
