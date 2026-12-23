"use client";
import { useEffect, useState } from "react";
export function usePageTab(initial: string, alternate: string) {
  const [value, onValueChange] = useState(initial);
  useEffect(() => {
    function read() {
      onValueChange(location.hash.slice(1) === alternate ? alternate : initial);
    }
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [initial, alternate]);
  return { value, onValueChange };
}
