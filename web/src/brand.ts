import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { api, type Brand } from "./api";

const KEY = "sathergate_brand";

// The last known name and logo paint first, so the tab and sidebar are right before the server answers.
function cached(): Brand | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "");
    if (typeof v?.name === "string" && typeof v?.icon === "string") return v;
  } catch {}
  return undefined;
}

export function useBrand(): Brand {
  const { data } = useQuery({ queryKey: ["brand"], queryFn: api.brand, initialData: cached, initialDataUpdatedAt: 0 });
  const brand = data ?? { name: "", icon: "" };
  useEffect(() => {
    if (!data) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {}
    const link = document.getElementById("icon") as HTMLLinkElement | null;
    if (link) link.href = data.icon || "data:,";
  }, [data]);
  return brand;
}

export function usePageTitle(page: string, brand: Brand) {
  useEffect(() => {
    document.title = [page, brand.name].filter(Boolean).join(" · ");
  }, [page, brand.name]);
}
