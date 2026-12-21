const TERMS_ENDPOINT = "https://api.splatter.se/v1/terms/FI";
const FINNISH_ORIGIN = "https://splatter.fi";
const VERSION_ID = /^[\w-]{1,200}$/;
const MAX_DOCUMENT_LENGTH = 60_000;

type PublishedTerms = {
  id: string;
  version: string;
  markdown: string;
};

export async function loadPublishedTerms(url: URL, fetcher: typeof fetch = fetch): Promise<PublishedTerms | null> {
  const versions = url.searchParams.getAll("version");
  const requested = versions[0];
  if (versions.length > 1 || (requested !== undefined && !VERSION_ID.test(requested))) return null;

  const response = await fetcher(requested ? `${TERMS_ENDPOINT}/${encodeURIComponent(requested)}` : TERMS_ENDPOINT, {
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
    headers: { accept: "application/json" },
  });
  if (response.status === 404) return null;
  if (!response.ok || response.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    throw new Error("Finnish terms unavailable");
  }

  const data = await response.json();
  if (data?.market !== "FI" || typeof data.id !== "string" || !VERSION_ID.test(data.id)
    || (requested && data.id !== requested) || typeof data.version !== "string" || !data.version.trim()
    || typeof data.markdown !== "string" || !data.markdown.trim() || data.markdown.length > MAX_DOCUMENT_LENGTH) {
    throw new Error("Invalid Finnish terms");
  }

  return { id: data.id, version: data.version, markdown: data.markdown };
}

function appendInline(container: HTMLElement, text: string, document: Document) {
  let index = 0;
  for (const match of text.matchAll(/\[([^\[\]\n]+)\]\(([^\s()]+)\)/g)) {
    const position = match.index ?? 0;
    container.append(text.slice(index, position));
    index = position + match[0].length;
    const [, label, target] = match;
    const isLocal = /^\/(?![/\\])/.test(target);
    if (!isLocal && !/^(?:https:\/\/|mailto:|tel:)/i.test(target)) {
      container.append(label);
      continue;
    }
    const href = URL.parse(target, FINNISH_ORIGIN);
    if (!href || href.username || href.password || (isLocal && href.origin !== FINNISH_ORIGIN)) {
      container.append(label);
      continue;
    }
    const link = document.createElement("a");
    link.className = "text-link";
    link.href = href.href;
    link.textContent = label;
    container.append(link);
  }
  container.append(text.slice(index));
}

export function renderTerms(terms: PublishedTerms, document: Document): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const version = document.createElement("p");
  version.textContent = `Versio ${terms.version}`;
  fragment.append(version);
  let title = true;

  for (const block of terms.markdown.replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/)) {
    const lines = block.split("\n");
    if (lines.every(line => /^[-*]\s+/.test(line))) {
      const list = document.createElement("ul");
      for (const line of lines) {
        const item = document.createElement("li");
        appendInline(item, line.replace(/^[-*]\s+/, ""), document);
        list.append(item);
      }
      fragment.append(list);
    } else {
      const heading = /^(#{1,6})\s+(.+)$/.exec(block);
      if (heading?.[1] === "#" && title && heading[2].trim() === "Käyttöehdot") continue;
      const element = document.createElement(heading ? (heading[1].length > 2 ? "h3" : "h2") : "p");
      appendInline(element, heading?.[2] ?? block.replace(/\n/g, " "), document);
      fragment.append(element);
    }
    title = false;
  }

  return fragment;
}
