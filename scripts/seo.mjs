// Search identity for the public personal portfolio. Keep canonical URLs
// consistent across HTML, structured data, Open Graph and the sitemap.
import {defaults} from "../src/content.mjs";
import {esc} from "../src/render.mjs";

export const canonical = "https://www.rautpradeep.com.np/";
export const title = "Pradeep Kumar Raut | Developer & Founder, Nepal";
export const description = "Pradeep Kumar Raut (Pradeep Raut), computer engineer and front-end developer from Janakpurdham, Nepal. Founder of Solutions Path Technology.";
export const portrait = canonical + "images/profile/portrait.webp";
const {profile, socials} = defaults;
const personId = canonical + "#person";
const siteId = canonical + "#website";
export const schema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": siteId,
      url: canonical,
      name: profile.name,
      alternateName: "Pradeep Raut",
      inLanguage: "en",
      publisher: {"@id": personId}
    },
    {
      "@type": "ProfilePage",
      "@id": canonical + "#profile",
      url: canonical,
      name: title,
      description,
      inLanguage: "en",
      isPartOf: {"@id": siteId},
      mainEntity: {
        "@type": "Person",
        "@id": personId,
        name: profile.name,
        alternateName: "Pradeep Raut",
        url: canonical,
        description,
        image: portrait,
        jobTitle: profile.role,
        worksFor: {
          "@type": "Organization",
          name: profile.company,
          url: profile.companyUrl
        },
        alumniOf: {
          "@type": "CollegeOrUniversity",
          name: "Nitte Meenakshi Institute of Technology"
        },
        sameAs: [...new Set([profile.github, profile.linkedin, ...socials.map(s => s.url)])]
      }
    }
  ]
};
export const seoHead = [
  '<title>' + esc(title) + '</title>',
  '<meta name="description" content="' + esc(description) + '">',
  '<meta name="robots" content="max-image-preview:large">',
  '<link rel="canonical" href="' + canonical + '">',
  '<meta property="og:type" content="profile">',
  '<meta property="og:site_name" content="' + esc(profile.name) + '">',
  '<meta property="og:title" content="' + esc(title) + '">',
  '<meta property="og:description" content="' + esc(description) + '">',
  '<meta property="og:url" content="' + canonical + '">',
  '<meta property="og:image" content="' + portrait + '">',
  '<meta property="og:image:width" content="950">',
  '<meta property="og:image:height" content="900">',
  '<meta property="og:image:alt" content="Pradeep Kumar Raut">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<meta name="twitter:title" content="' + esc(title) + '">',
  '<meta name="twitter:description" content="' + esc(description) + '">',
  '<meta name="twitter:image" content="' + portrait + '">',
  '<meta name="twitter:image:alt" content="Pradeep Kumar Raut">',
  '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g,"\\u003c") + '</script>'
].join("\n");

// The owner page is crawlable so crawlers can read its existing noindex
// directives. Authentication, not robots.txt, protects private content.
export const robotsTxt = 'User-agent: *\nAllow: /\nSitemap: ' + canonical + 'sitemap.xml\n';
export const sitemapXml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
  + '  <url><loc>' + canonical + '</loc><image:image><image:loc>' + portrait + '</image:loc></image:image></url>\n'
  + '</urlset>\n';
