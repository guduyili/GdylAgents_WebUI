"use client";

import React, { useEffect, useRef } from "react";

interface MarkmapViewProps {
  content: string;
}

export function MarkmapView({ content }: MarkmapViewProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !content) return;

    let cancelled = false;

    async function render() {
      try {
        const [{ Transformer }, { Markmap, loadCSS, loadJS }] =
          await Promise.all([
            import("markmap-lib"),
            import("markmap-view"),
          ]);

        if (cancelled || !svgRef.current) return;

        // Clear previous render
        svgRef.current.innerHTML = "";

        const transformer = new Transformer();
        const { root, features } = transformer.transform(content);
        const { styles, scripts } = transformer.getUsedAssets(features);

        if (styles) loadCSS(styles);
        if (scripts) await loadJS(scripts, { getMarkmap: () => ({ Markmap }) });

        if (cancelled || !svgRef.current) return;

        Markmap.create(svgRef.current, {}, root);
      } catch (err) {
        console.error("Markmap render error:", err);
      }
    }

    render();

    return () => {
      cancelled = true;
    };
  }, [content]);

  return (
    <svg
      ref={svgRef}
      style={{ width: "100%", height: "100%", minHeight: "500px" }}
    />
  );
}
