import { useState } from "react";

import type { LinkPreview } from "@runlet/shared";

import { useLinkPreview } from "../lib/link-preview";

/**
 * Cards for the links in a message: picture, title, description and site
 * (LinkPreviewView.swift). Each appears once its preview arrives; a link
 * without one stays plain text in the message.
 */
export function LinkPreviews({
  links,
  align = "start"
}: {
  links: string[];
  align?: "start" | "end";
}) {
  if (links.length === 0) return null;
  return (
    <div className={`link-previews ${align === "end" ? "items-end" : ""}`}>
      {links.map((link) => (
        <LinkCardLoader key={link} link={link} />
      ))}
    </div>
  );
}

function LinkCardLoader({ link }: { link: string }) {
  const preview = useLinkPreview(link);
  return preview ? <LinkCard preview={preview} /> : null;
}

function LinkCard({ preview }: { preview: LinkPreview }) {
  const [imageOk, setImageOk] = useState(true);
  const [iconOk, setIconOk] = useState(true);
  const host = new URL(preview.url).hostname.replace(/^www\./, "");
  return (
    <a
      className="link-card"
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {preview.image && imageOk && (
        <img
          className="link-card-image"
          src={preview.image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageOk(false)}
        />
      )}
      <span className="link-card-body">
        <span className="link-card-site">
          {preview.icon && iconOk && (
            <img
              src={preview.icon}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setIconOk(false)}
            />
          )}
          <span className="truncate">{preview.siteName ?? host}</span>
        </span>
        <span className="link-card-title">{preview.title}</span>
        {preview.description && (
          <span className="link-card-desc">{preview.description}</span>
        )}
      </span>
    </a>
  );
}
