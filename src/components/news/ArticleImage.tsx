"use client";

import { useEffect, useState } from "react";

interface ArticleImageProps {
  src: string;
  fallback: string;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
}

export function ArticleImage({
  src,
  fallback,
  alt,
  className = "h-full w-full object-cover",
  loading = "lazy",
}: ArticleImageProps) {
  const [current, setCurrent] = useState(src || fallback);

  useEffect(() => {
    setCurrent(src || fallback);
  }, [src, fallback]);

  return (
    <img
      src={current}
      alt={alt}
      loading={loading}
      onError={() => {
        if (current !== fallback) setCurrent(fallback);
      }}
      className={className}
    />
  );
}
