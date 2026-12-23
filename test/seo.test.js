import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import { json } from '../lib/v2-http.js';

const origin = 'https://www.flavorfusioncaterer.com';
const read = path => readFileSync(new URL('..' + path, import.meta.url), 'utf8');
const paths = ['/', '/wedding-catering-mumbai/', '/corporate-event-catering/',
  '/house-party-catering/', '/traditional-banana-leaf-catering/', '/privacy/', '/premium-catering-mumbai/'];
const pages = paths.map(path => read(path + 'index.html'));
const attr = (tag, key) => tag.match(new RegExp(' ' + key + '="([^"]*)"'))?.[1];
const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
const clean = text => text.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&');
const graph = schema(pages[0])['@graph'];

test('sitemap covers canonical public pages and their content photos', () => {
  const sitemap = read('/sitemap.xml');
  assert.ok(read('/robots.txt').includes('Sitemap: ' + origin + '/sitemap.xml'));
  const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => m[1]);
  const urls = entries.map(entry => entry.match(/<loc>(.*?)<\/loc>/)[1]);
  assert.deepEqual(urls.toSorted(), paths.map(p => origin + p).sort());
  pages.forEach((html, i) => {
    const url = origin + paths[i];
    assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
    const photos = [...html.matchAll(/<img [^>]*\.webp[^>]*>/g)]
      .filter(([tag]) => attr(tag, 'alt')).map(([tag]) => origin + attr(tag, 'src'));
    const indexed = [...entries[urls.indexOf(url)].matchAll(/<image:loc>(.*?)<\/image:loc>/g)].map(m => m[1]);
    assert.deepEqual(indexed.sort(), [...new Set(photos)].sort());
  });
});

test('unique titles and summaries, indexability and correct share images', async () => {
  const titles = new Set(), summaries = new Set();
  for (const [i, html] of pages.entries()) {
    const meta = Object.fromEntries([...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)">/g)]
      .map(([, key, value]) => [key, value]));
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    titles.add(title);
    summaries.add(meta.description);
    assert.equal(html.match(/<h1\b/g).length, 1);
    assert.match(meta.robots, /^index, follow, max-image-preview:large$/);
    assert.equal(meta['og:url'], origin + paths[i]);
    for (const key of ['og', 'twitter']) {
      assert.equal(meta[key + ':title'], title);
      assert.equal(meta[key + ':description'], meta.description);
      assert.ok(meta[key + ':image:alt']);
      assert.equal(meta[key + ':image'], meta['og:image']);
    }
    const image = new URL(meta['og:image']);
    assert.equal(image.origin, origin);
    const photo = await sharp('.' + image.pathname).metadata();
    assert.equal(photo.format, 'jpeg');
    assert.equal(photo.width, Number(meta['og:image:width']));
    assert.equal(photo.height, Number(meta['og:image:height']));
  }
  assert.equal(titles.size, pages.length);
  assert.equal(summaries.size, pages.length);
});

test('responsive source widths, fallback dimensions and hero preload match', async () => {
  for (const html of pages) {
    for (const [tag] of html.matchAll(/<img src="[^"]+\.webp"[^>]*>/g)) {
      const photo = await sharp('.' + attr(tag, 'src')).metadata();
      assert.equal(photo.width, Number(attr(tag, 'width')));
      assert.equal(photo.height, Number(attr(tag, 'height')));
      assert.ok(attr(tag, 'sizes'));
      assert.notEqual(attr(tag, 'alt'), undefined);
      for (const candidate of attr(tag, 'srcset').split(', ')) {
        const [file, width] = candidate.split(' ');
        const variant = await sharp('.' + file).metadata();
        assert.equal(variant.width + 'w', width, file);
        assert.ok(Math.abs(variant.height - variant.width * photo.height / photo.width) < 1);
      }
      if (attr(tag, 'fetchpriority') === 'high') {
        const preload = html.match(/<link rel="preload" as="image"[^>]+>/)[0];
        assert.equal(attr(preload, 'imagesrcset'), attr(tag, 'srcset'));
        assert.equal(attr(preload, 'imagesizes'), attr(tag, 'sizes'));
      } else assert.equal(attr(tag, 'loading'), 'lazy');
    }
  }
});

test('service links, business catalogue and breadcrumb paths agree', () => {
  const business = graph.find(item => item['@type'] === 'FoodEstablishment');
  const offers = business.hasOfferCatalog.itemListElement.map(o => o.itemOffered);
  const links = [...pages[0].matchAll(/<a class="service-link" href="([^"]+)"><h3>([^<]+)<\/h3>/g)];
  assert.equal(links.length, 4);
  for (const [, path, heading] of links) {
    assert.ok(heading.length > 8);
    const url = origin + path;
    const entities = schema(read(path + 'index.html'))['@graph'];
    const service = entities.find(item => item['@type'] === 'Service');
    const crumbs = entities.find(item => item['@type'] === 'BreadcrumbList');
    assert.equal(service.provider['@id'], business['@id']);
    assert.equal(service['@id'], offers.find(item => item.url === url)['@id']);
    assert.deepEqual(crumbs.itemListElement.map(item => item.item), [origin + '/', url]);
  }
});

test('quote and callback share occasion chips and contact details with separate callback consent', () => {
  const contact = pages[0].match(/<section [^>]*id="contact"[^>]*>([\s\S]*?)<\/section>/)[1];
  const forms = [...contact.matchAll(/<form [^>]*>[\s\S]*?<\/form>/g)];
  assert.equal(forms.length, 1);
  const form = forms[0][0];
  assert.match(contact, /id="quick-quote" data-section-route/);
  assert.match(contact, /id="callback" data-section-route/);
  assert.match(form, /action="\/api\/callback" method="post"/);
  assert.deepEqual([...form.matchAll(/type="radio" name="occasion" value="([^"]+)"/g)].map(m => m[1]),
    ['wedding', 'corporate', 'home', 'traditional', 'grazing']);
  for (const name of ['guests', 'area', 'date', 'menu-style', 'notes', 'name', 'mobile', 'count']) {
    assert.equal(form.split('name="' + name + '"').length, 2, name);
  }
  const fields = form.match(/<fieldset id="callback-fields" hidden disabled>([\s\S]*?)<\/fieldset>/)[1];
  assert.match(fields, /name="consent"[^>]*required/);
  for (const name of ['name', 'mobile']) assert.match(form, new RegExp('name="' + name + '"[^>]*required'));
  for (const id of ['occasion', 'guests', 'area']) assert.ok(form.includes('id="summary-' + id + '"'));
  assert.match(form, /id="quote-whatsapp" type="button"/);
  assert.match(form, /id="quote-callback" type="submit"/);
});

test('regional menu and FAQ markup reflect actual tabs and customer answers', () => {
  const menu = graph.find(item => item.hasMenu).hasMenu;
  const tabs = [...pages[0].matchAll(/<button [^>]*data-menu="([^"]+)"[^>]*>([^<]+)<\/button>/g)];
  assert.equal(tabs.length, 6);
  const regional = pages[0].match(/<section [^>]*id="banana-menu"[^>]*>([\s\S]*?)<\/section>/)[1];
  assert.doesNotMatch(regional, /<details\b|class="courses"/);
  assert.equal(regional.match(/class="culinary-highlights"/g).length, tabs.length);
  assert.equal(regional.match(/data-quote-menu=/g).length, tabs.length);
  assert.deepEqual(menu.hasMenuSection.map(s => [s.name, s.url]),
    tabs.map(([, key, title]) => [title, origin + '/banana-menu?region=' + key]));
  const faq = graph.find(item => item['@type'] === 'FAQPage');
  const answers = [...pages[0].matchAll(/<details><summary>(.*?)<\/summary><p>(.*?)<\/p><\/details>/g)];
  assert.ok(answers.length);
  assert.deepEqual(faq.mainEntity.map(q => [q.name, q.acceptedAnswer.text]),
    answers.map(([, q, answer]) => [clean(q), clean(answer)]));
});

test('API JSON responses opt out of indexing', () => {
  assert.equal(json({}).headers.get('X-Robots-Tag'), 'noindex');
});

test('homepage refinements follow the shared theme and stay off service pages', () => {
  for (const [index, html] of pages.entries()) {
    const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)];
    const files = styles.map(m => m[1].split('?')[0]);
    if (index === 0) assert.deepEqual(files.slice(-2), ['/sage.css', '/refinements.css']);
    else {
      assert.equal(files.at(-1), '/sage.css');
      assert.ok(!files.includes('/refinements.css'));
    }
    assert.ok(html.includes('<meta name="theme-color" content="#fcf8ef">'));
  }
});

test('homepage follows the main menu order and the hero arrow leads to About', () => {
  const html = pages[0];
  const sections = [...html.matchAll(/<section [^>]*>/g)].map(([tag]) =>
    attr(tag, 'id') || attr(tag, 'class'));
  assert.deepEqual(sections.slice(0, 12), [
    'top', 'about', 'services', 'menu', 'packages', 'premium', 'house-party',
    'banana-menu', 'grazing-tables', 'venues', 'gallery', 'testimonials'
  ]);
  assert.match(html, /class="story-jump" href="\/about"/);
});

test('desktop and mobile navigation follow the homepage order and open the matching menu tabs', () => {
  const serviceRoutes = ['/about', '/services', '/menu', '/menu?collection=premium', '/banana-menu', '/venues', '/gallery', '/testimonials'];
  for (const html of pages) {
    const routes = html === pages[0] ? ['/services', '/menu', '/gallery', '/testimonials', '/contact'] : serviceRoutes;
    for (const type of ['Main', 'Mobile']) {
      const nav = html.split('aria-label="' + type + ' navigation">')[1].split('</nav>')[0];
      const links = [...nav.matchAll(/<a [^>]+>/g)].map(([tag]) => attr(tag, 'href'));
      assert.deepEqual(links, type === 'Mobile' ? ['/', ...routes] : routes);
    }
  }
});

test('explorer tabs own five unique panels and use existing section routes', () => {
  const html = pages[0];
  const tabs = [...html.matchAll(/<a role="tab" [^>]+>/g)].map(m => m[0]);
  assert.deepEqual(tabs.map(tab => attr(tab, 'href')),
    ['/menu', '/menu?collection=premium', '/house-party', '/banana-menu', '/grazing-tables']);
  const owners = tabs.map(t => attr(t, 'aria-controls'));
  assert.equal(new Set(owners).size, 5);
  tabs.forEach((tab, i) => {
    const panel = html.match(new RegExp('<section [^>]*id="' + owners[i] + '"[^>]*>'))[0];
    assert.equal(attr(panel, 'role'), 'tabpanel');
    assert.equal(attr(panel, 'aria-labelledby'), attr(tab, 'id'));
    assert.equal(attr(tab, 'aria-selected'), String(!i));
    assert.equal(panel.includes(' hidden'), i > 0);
  });
});

test('review invitation links to the full form and uses the permanent QR', () => {
  const html = pages[0];
  assert.equal(html.match(/class="logo-img"/g).length, 2);
  assert.equal(html.split('src="/images/optimized/brand-wordmark-v1.svg"').length, 3);
  assert.match(html, /class="review-invite">[\s\S]*?flavor-fusion-review-qr.svg" width="240" height="240"[\s\S]*?href="\/review">Leave a Review/);
  const invite = html.split('class="review-invite">')[1].split('</figure>')[0];
  for (const format of ['png', 'svg']) {
    assert.ok(invite.includes('href="/images/flavor-fusion-review-qr.' + format + '" download'));
  }
  assert.match(html, /id="review" hidden data-section-route/);
  assert.match(html, /id="review-form" action="\/api\/reviews" method="post"/);
  assert.equal(html.match(/class="quote-step(?: quote-summary)?"/g).length, 3);
  assert.equal(html.match(/class="logo logo-box"/g).length, 2);
});

test('premium menu links, WhatsApp menu names and structured data stay in sync', () => {
  const path = '/premium-catering-mumbai/';
  assert.ok(pages[0].includes('href="' + path + '">Premium Menus</a>'));
  const html = read(path + 'index.html');
  const service = graph.find(item => item.hasOfferCatalog).hasOfferCatalog.itemListElement
    .find(o => o.itemOffered.url === origin + path).itemOffered;
  const entities = schema(html)['@graph'];
  assert.equal(service['@id'], entities.find(item => item['@type'] === 'Service')['@id']);
  const menu = entities.find(item => item['@type'] === 'Menu');
  const cards = [...html.matchAll(/<details class="full-menu">([\s\S]*?)<\/details>/g)];
  assert.equal(cards.length, 6);
  const preview = pages[0].match(/<section class="premium-preview"[^>]*>([\s\S]*?)<\/section>/)[1];
  assert.ok(preview.includes('href="' + path + '">Explore Full Premium Menus</a>'));
  assert.ok(preview.includes('include a grazing table setup'));
  const links = [...preview.matchAll(/<a class="premium-card" href="([^"]+)">\s*<h3>([^<]+)<\/h3>\s*<p>([^<]+)<\/p>/g)];
  assert.equal(links.length, cards.length);
  const photos = [...preview.matchAll(/<span class="menu-photo"><img src="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(photos).size, cards.length);
  const quoteScript = read('/growth.js');
  const ids = cards.map(([, card], index) => {
    const [, name, description] = card.match(/<summary><span>(.*?)<\/span><small>(.*?)<\/small><\/summary>/);
    const [, id] = card.match(/href="\/quick-quote\?menu=([a-z-]+)"/);
    assert.equal(links[index][1], path + '?menu=' + id);
    assert.equal(links[index][2], name);
    assert.ok(card.includes('<template><img src="' + photos[index] + '"'));
    assert.ok(card.includes('<li>Grazing table setup</li>'));
    assert.equal(menu.hasMenuSection[index].name, clean(name));
    assert.equal(menu.hasMenuSection[index].description, clean(description));
    assert.ok(quoteScript.includes("['" + id + "', '" + clean(name) + "']"), id);
    return id;
  });
  assert.equal(new Set(ids).size, cards.length);
  assert.doesNotMatch(html, /₹|\.pdf\b|per guest|per plate/i);
});

test('service links in every footer match the homepage destinations and labels', () => {
  function services(html) {
    const nav = html.match(/<nav aria-labelledby="footer-services">([\s\S]+?)<\/nav>/)[1];
    return [...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([, path, name]) => [path, name]);
  }
  const expected = services(pages[0]);
  assert.ok(expected.length);
  pages.forEach((html, index) => assert.deepEqual(services(html), expected, paths[index]));
});
