import { SITE_URL } from '../data/seoConfig';

function upsertMeta(selector, attrs) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    Object.entries(attrs).forEach(([key, value]) => {
      if (key !== 'content') el.setAttribute(key, value);
    });
    document.head.appendChild(el);
  }
  el.setAttribute('content', attrs.content);
}

function upsertLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyRouteSeo({
  title,
  description,
  canonical = `${SITE_URL}/`,
  ogTitle,
  ogDescription,
  robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
}) {
  if (typeof document === 'undefined') return;

  document.title = title;

  upsertMeta('meta[name="description"]', { name: 'description', content: description });
  upsertMeta('meta[name="robots"]', { name: 'robots', content: robots });

  upsertLink('canonical', canonical);

  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: ogTitle || title });
  upsertMeta('meta[property="og:description"]', {
    property: 'og:description',
    content: ogDescription || description,
  });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical });

  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: ogTitle || title });
  upsertMeta('meta[name="twitter:description"]', {
    name: 'twitter:description',
    content: ogDescription || description,
  });
}
