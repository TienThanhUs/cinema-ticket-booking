# Movie Catalog UI

Customer movie discovery is a client-rendered SPA feature.

| Route         | Component                   | Behavior                                                                                                                                         |
| ------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`           | `pages/MoviesHomePage.jsx`  | Lists published movies with future `on_sale` showtimes by default; the catalog toggle lists all published movies. Search suggestions use the selected scope. |
| `/movies/:id` | `pages/MovieDetailPage.jsx` | Loads a published movie by UUID, lists future open-sale showtimes, and links to seat selection.                                                  |

Data is loaded through TanStack Query and `apiFetch`; the frontend does not access the database directly. Public movie share links go to `/share/movies/:slug`, which is server-rendered by the API for social previews. Poster images use fixed aspect ratios and lazy loading in the catalog grid.
