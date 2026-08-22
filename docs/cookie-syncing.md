---
title: "The Web Cookie Book: Cookie syncing"
---

[Docs home](index.html) · [The Web Cookie Book](web-cookie-book.html) · [How cookies work](how-cookies-work.html) · [Evercookie tracking](evercookie.html)

# Cookie syncing

A cookie does not have to stay with the company that set it.

**Cookie syncing** is the practice of two or more trackers comparing notes so they can map their separate identifiers to the same browser. One company may know you as `A123`. Another may know you as `B987`. If they exchange those IDs, both parties can enrich their profile without either one being the only place where the identifier started.

That exchange usually happens through ordinary web requests: redirects, image loads, script loads, or iframe navigations that carry an ID in the URL. The browser is not breaking its cookie rules. Each company still reads only its own cookies. The sharing happens because one request tells the next company what ID to associate.

## On this page

* TOC
{:toc}

## Why it matters

Cookie syncing helps explain why clearing one company’s cookies may not reset what the ad-tech ecosystem knows about you.

If tracker A and tracker B have already linked their IDs, then deleting only tracker A’s cookie may not be enough. The next time both trackers appear on the same page, one can help the other rebuild the link.

This is also why the tracking world is larger than a single cookie jar. The browser may store one ID per domain, but the companies behind those domains can still connect the dots server-side.

## A simple example

Imagine you open a local news article. The page loads two third-party services behind the scenes:

1. an ad-tech script from `ads.tracker-a.example`
2. a matching endpoint from `match.tracker-b.example`

Tracker A already has its own cookie for your browser:

```http
Cookie: id=A123
```

When Tracker A runs on the page, it creates a hidden request to Tracker B that includes Tracker A's identifier in the URL:

```text
https://match.tracker-b.example/sync?partner=tracker-a&id=A123
```

Tracker B receives that request. It may also already have its own cookie for the same browser:

```http
Cookie: id=B987
```

Now Tracker B can store a server-side mapping such as:

```text
tracker-a:A123 <-> tracker-b:B987
```

The important point is that neither company needs to read the other's cookie directly. Tracker A sends **its own** ID in a request. Tracker B links that ID to **its own** cookie when the browser arrives. After that, both companies can treat `A123` and `B987` as the same browser.

## This does not break the same-origin policy

A common point of confusion: cookie syncing does **not** require one site to read another site’s cookies from JavaScript.

The same-origin policy still holds. `tracker-a.example` cannot call `document.cookie` on `tracker-b.example`.

What changes is the request flow:

- tracker A learns its own identifier from its own cookie
- tracker A places that identifier into a request URL or redirect
- tracker B receives the identifier on its own server
- tracker B links it to its own cookie value

That is a server-to-server data join built on top of normal browser traffic.

## Where the ID usually travels

Common places to look:

- **Query parameters** like `id=`, `uid=`, `match=`, `partner_id=`, `google_nid=`
- **Redirect targets** where one tracker forwards the browser to another
- **Referer headers** when a page URL or prior request already contains an identifier
- **Pixel or iframe URLs** whose only job is to trigger an ID exchange

The exact parameter names vary. The pattern is what matters: a stable-looking identifier from one context reappears in another company’s request.

## Why this pattern matters in practice

Cookie syncing shows up wherever multiple third parties want to identify the same browser for advertising, measurement, or attribution. If you inspect a modern page and see several ad-tech or analytics domains talking to each other, you should assume that some of them may be exchanging identifiers even if the exchange is not obvious from one request alone.

That does not mean every third-party request is a sync request. It means you should not treat each tracker as an isolated silo just because the browser stores their cookies separately.

Safari does try to cut down this kind of cross-site tracking. Intelligent Tracking Prevention blocks third-party cookies by default and limits how embedded third parties can keep or reuse cross-site state. That makes straightforward cookie syncing harder than it was in older browsers. But it does not make the problem disappear. A first-party site can still send identifiers to another party in a request, and trackers can still join data on their own servers after the browser leaves the page.

## How to inspect it in Safari

You can look for syncing behavior in Safari’s Web Inspector.

### 1. Open the Network tab

Open **Develop → Show Web Inspector**, then load the page and switch to **Network**.

### 2. Filter to third-party requests

Look for requests whose hostnames do not match the site in the address bar. Ad-tech, analytics, and tag-manager domains are the usual suspects.

### 3. Inspect request URLs

Click a request and look for long or repeated identifiers in the URL:

```text
https://sync.example.net/pixel?partner=alpha&id=4f9c2a8e7b1d
```

A short flag like `v=1` is usually not interesting. A long stable value that looks copied between requests is.

### 4. Compare across requests

If the same value appears in:

- a cookie from one domain, and
- a request parameter sent to another domain

then you likely found a sync event or part of one.

### 5. Check redirects

A sync flow may be split across several 302 redirects. Follow the chain instead of judging one request in isolation.

## Console snippets for spotting likely sync flows

Safari's Network tab is still the best source of truth, but a few console snippets can help you narrow the search.

Two limits up front:

- these snippets can see only cookies visible to page JavaScript, not `HttpOnly` cookies
- they cannot reconstruct server-side joins, redirect hops, or requests that already finished before you installed the hook

### Snippet 1: scan the current page for cookie values inside URLs

This snippet collects the current page's readable cookie values, then looks for those values inside:

- loaded resource URLs from the Performance API
- `src` and `href` attributes already present in the DOM

Paste into the console:

```js
;(() => {
  const cookies = Object.fromEntries(
    document.cookie.split('; ').filter(Boolean).map(pair => {
      const i = pair.indexOf('=')
      return [pair.slice(0, i), pair.slice(i + 1)]
    })
  )

  const entries = Object.entries(cookies).filter(([, value]) => value && value.length >= 8)
  if (!entries.length) {
    console.log('No readable cookie values long enough to inspect.')
    return
  }

  const urls = new Set()

  performance.getEntriesByType('resource').forEach(r => urls.add(r.name))

  document.querySelectorAll('[src],[href]').forEach(el => {
    const src = el.getAttribute('src')
    const href = el.getAttribute('href')
    if (src) urls.add(new URL(src, location.href).href)
    if (href) urls.add(new URL(href, location.href).href)
  })

  const hits = []
  for (const url of urls) {
    for (const [cookieName, cookieValue] of entries) {
      if (!url.includes(cookieValue)) continue
      hits.push({ cookieName, cookieValue, url })
    }
  }

  if (!hits.length) {
    console.log('No loaded resource URLs or DOM URLs contained a readable cookie value.')
    return
  }

  console.table(hits.map(hit => ({
    cookie: hit.cookieName,
    valuePreview: hit.cookieValue.slice(0, 24) + (hit.cookieValue.length > 24 ? '…' : ''),
    url: hit.url
  })))
})()
```

What it is good at:

- spotting obvious cases where one domain's cookie value gets copied into a request URL
- surfacing third-party pixels, iframes, or script URLs worth inspecting in Network

What it misses:

- `HttpOnly` cookies
- URLs that encode, hash, or transform the ID before sending it
- redirects that no longer appear in the DOM

### Snippet 2: install one combined watcher for future requests

This version combines the useful parts into one snippet:

- `fetch()`
- `XMLHttpRequest`
- `img.src`
- `script.src`
- `iframe.src`

Install it, then interact with the page without reloading:

```js
;(() => {
  const cookies = Object.fromEntries(
    document.cookie.split('; ').filter(Boolean).map(pair => {
      const i = pair.indexOf('=')
      return [pair.slice(0, i), pair.slice(i + 1)]
    })
  )

  const watched = Object.entries(cookies).filter(([, value]) => value && value.length >= 8)
  if (!watched.length) {
    console.log('No readable cookie values long enough to watch.')
    return
  }

  const preview = value => value.slice(0, 24) + (value.length > 24 ? '…' : '')
  const seen = new Set()

  const checkUrl = (kind, url) => {
    if (!url) return

    let abs
    try {
      abs = String(new URL(url, location.href))
    } catch {
      return
    }

    for (const [cookieName, cookieValue] of watched) {
      if (!abs.includes(cookieValue)) continue

      const key = kind + '|' + cookieName + '|' + abs
      if (seen.has(key)) continue
      seen.add(key)

      console.warn('[cookie-sync?]', {
        kind,
        cookie: cookieName,
        valuePreview: preview(cookieValue),
        url: abs
      })
    }
  }

  const origFetch = window.fetch
  window.fetch = async function (...args) {
    checkUrl('fetch', args[0] instanceof Request ? args[0].url : args[0])
    return origFetch.apply(this, args)
  }

  const origOpen = XMLHttpRequest.prototype.open
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    checkUrl('xhr', url)
    return origOpen.call(this, method, url, ...rest)
  }

  const watchAttr = (ctor, attr, kind) => {
    const desc = Object.getOwnPropertyDescriptor(ctor.prototype, attr)
    if (!desc?.set || !desc?.get) return

    Object.defineProperty(ctor.prototype, attr, {
      configurable: true,
      enumerable: desc.enumerable,
      get() {
        return desc.get.call(this)
      },
      set(value) {
        checkUrl(kind, value)
        return desc.set.call(this, value)
      }
    })
  }

  watchAttr(HTMLImageElement, 'src', 'img')
  watchAttr(HTMLScriptElement, 'src', 'script')
  watchAttr(HTMLIFrameElement, 'src', 'iframe')

  console.log('Combined cookie sync watcher installed. Interact with the page without reloading.')
})()
```

Do not reload after pasting it into the console. The hook lives only in the current page context, so a reload or navigation destroys it. It is useful for requests triggered by clicks, form interactions, lazy-loaded widgets, consent flows, infinite scroll, and other activity that happens **after** you install it.

If you need to catch requests during the initial page load, use a userscript, a browser extension, or DevTools' Network tab instead of a paste-into-console hook.

This catches more real pages than `fetch()` and XHR hooks alone because many trackers still send data through pixels, scripts, and iframes.

### Tested example: Alameda CERT

On `https://www.alamedaca.gov/Departments/Fire-Department/Alameda-CERT`, the passive scan found the page's `_fbp` cookie value copied into a Facebook Pixel request:

```text
https://www.facebook.com/tr/?...&fbp=fb.1.1784226539506.219336057608471280&...
```

That is a good example of why the passive scan belongs first: it can surface an obvious cross-request identifier even when the active watcher does not catch the exact request path during your session.

These snippets are best for answering a narrower question: "Is this page copying one of its readable cookie values into outbound requests?" They do not replace the Network tab, and they still miss `HttpOnly` cookies, transformed IDs, redirect-only exchanges, and server-side joins.


## What deletion can and cannot do

Deleting cookies still matters. It removes the browser-side identifier for that domain.

But cookie syncing changes the recovery story:

- deleting one tracker’s cookie breaks one local handle
- it does not erase mappings already stored on remote servers
- if both trackers appear again later, they may rebuild the browser-side link

That is one reason privacy tools often combine cookie clearing with tracker blocking. Clearing storage removes current identifiers. Blocking requests reduces the chances of those identifiers being reconnected.

## Relationship to evercookies

Cookie syncing and evercookies are related, but they are not the same thing.

- **Cookie syncing** links identifiers between different companies or domains.
- **Evercookies** copy one identifier into multiple browser storage locations so it survives deletion.

A tracker can use one technique without the other. A determined tracker can also combine them.

## A practical reading rule

When you inspect a suspicious page, ask two separate questions:

1. **Where is the identifier stored?** Cookies, localStorage, IndexedDB, cache, something else?
2. **Where is the identifier sent?** Only back to the same site, or onward to other parties too?

Your current cookie jar answers the first question. The Network tab often answers the second.

## Sources

- Safari Web Inspector, Network and Storage panels
