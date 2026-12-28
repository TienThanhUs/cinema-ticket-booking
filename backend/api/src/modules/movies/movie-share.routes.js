import { Router } from 'express';
import { movieSlugParamSchema } from '@cinema/shared';
import { validate } from '../../middlewares/validate.js';
import { env } from '../../config/env.js';

function escapeHtml(value = '') {
  return String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  );
}

function movieDescription(movie) {
  const synopsis = movie.synopsis
    ?.replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (synopsis || `${movie.title} · ${movie.durationMinutes} phút · ${movie.language}`).slice(
    0,
    300
  );
}

export function createMovieShareRouter({ moviesRepo }) {
  const router = Router();
  router.get('/:slug', validate({ params: movieSlugParamSchema }), async (req, res, next) => {
    try {
      const movie = await moviesRepo.findPublishedBySlug(req.validated.params.slug);
      if (!movie)
        return res
          .status(404)
          .type('html')
          .send(
            '<!doctype html><html lang="vi"><meta charset="utf-8"><title>Không tìm thấy phim</title><h1>Không tìm thấy phim</h1></html>'
          );
      const title = `${movie.title} | Cinema VN`;
      const description = movieDescription(movie);
      const origin = new URL(env.FRONTEND_URL).origin;
      const shareUrl = `${origin}/share/movies/${encodeURIComponent(movie.slug)}`;
      const isAbsolutePoster = movie.posterUrl && /^https?:\/\//i.test(movie.posterUrl);
      const isRelativePoster =
        movie.posterUrl && movie.posterUrl.startsWith('/') && !movie.posterUrl.startsWith('//');
      const posterSrc = isAbsolutePoster || isRelativePoster ? movie.posterUrl : null;
      const ogPosterUrl = isAbsolutePoster
        ? movie.posterUrl
        : isRelativePoster
          ? `${origin}${movie.posterUrl}`
          : null;
      const image = ogPosterUrl
        ? `<meta property="og:image" content="${escapeHtml(ogPosterUrl)}"><meta name="twitter:image" content="${escapeHtml(ogPosterUrl)}">`
        : '';
      const genreNames = movie.genres.map((genre) => genre.name).join(', ');
      res.set('Cache-Control', 'public, max-age=60, s-maxage=300');
      res.set(
        'Content-Security-Policy',
        "default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
      );
      return res.status(200).type('html').send(`<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(shareUrl)}"><meta property="og:type" content="website"><meta property="og:locale" content="vi_VN">
<meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(shareUrl)}">${image}
<meta name="twitter:card" content="${ogPosterUrl ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}">
<style>body{font:16px/1.6 system-ui,sans-serif;margin:0;background:#111;color:#f5f5f5}.wrap{max-width:900px;margin:4rem auto;padding:0 1.5rem;display:grid;gap:2rem;grid-template-columns:minmax(180px,320px) 1fr;align-items:start}img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover;background:#191b1f}h1{line-height:1.15}a{display:inline-block;padding:.75rem 1.25rem;background:#f5f5f5;color:#111;text-decoration:none;font-weight:700}a:focus-visible{outline:2px solid #fff;outline-offset:2px}@media(max-width:640px){.wrap{grid-template-columns:1fr;margin:2rem auto}img{max-width:280px}}</style></head>
<body><main class="wrap">${posterSrc ? `<img src="${escapeHtml(ogPosterUrl)}" alt="Poster phim ${escapeHtml(movie.title)}" width="320" height="480">` : ''}<article><p>PHIM</p><h1>${escapeHtml(movie.title)}</h1><p>${escapeHtml(description)}</p><dl><dt>Thể loại</dt><dd>${escapeHtml(genreNames || 'Đang cập nhật')}</dd><dt>Thời lượng</dt><dd>${movie.durationMinutes} phút</dd><dt>Ngôn ngữ</dt><dd>${escapeHtml(movie.language)}</dd><dt>Phân loại</dt><dd>${escapeHtml(movie.ageRating)}</dd></dl><a href="${escapeHtml(origin)}/showtimes?movie=${encodeURIComponent(movie.id)}">Xem suất chiếu</a></article></main></body></html>`);
    } catch (error) {
      return next(error);
    }
  });
  return router;
}
