import { useEffect } from "react";

export interface ShareMeta {
  title: string;
  description: string;
}

function setMetaContent(selector: string, content: string) {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.content = content;
}

/**
 * Dynamically updates document.title and Open Graph / Twitter / description meta tags
 * so browser share sheets, bookmarks, and tabs reflect the live game difficulty and outcome.
 */
export function useShareMeta({ title, description }: ShareMeta): void {
  useEffect(() => {
    document.title = title;
    setMetaContent('meta[name="description"]', description);
    setMetaContent('meta[property="og:title"]', title);
    setMetaContent('meta[property="og:description"]', description);
    setMetaContent('meta[name="twitter:title"]', title);
    setMetaContent('meta[name="twitter:description"]', description);
  }, [title, description]);
}
