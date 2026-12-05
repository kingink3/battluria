export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, text?: string, className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function button(label: string, action: () => void, className?: string): HTMLButtonElement {
  const node = element("button", label, className);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

export function link(label: string, url: string): HTMLAnchorElement {
  const node = element("a", label);
  node.href = url;
  node.target = "_blank";
  node.rel = "noopener noreferrer";
  return node;
}

export function paragraph(text: string, className?: string): HTMLParagraphElement {
  return element("p", text, className);
}

export function list(items: (string | HTMLElement)[]): HTMLUListElement {
  const node = element("ul");
  for (const item of items) {
    const row = element("li");
    row.append(item);
    node.append(row);
  }
  return node;
}

export const number = new Intl.NumberFormat("en", { maximumFractionDigits: 6 });
export const ordinalCentury = (century: number) => century + "th century";
