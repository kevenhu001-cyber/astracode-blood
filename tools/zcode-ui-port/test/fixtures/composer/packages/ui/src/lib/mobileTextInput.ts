export function resolveMobileInputTextSizeClassName({ avoidIosInputFocusZoom }: { avoidIosInputFocusZoom: boolean }): "text-ui-base leading-5" | "text-mobile-input-safe leading-6" {
  return avoidIosInputFocusZoom ? "text-mobile-input-safe leading-6" : "text-ui-base leading-5";
}
