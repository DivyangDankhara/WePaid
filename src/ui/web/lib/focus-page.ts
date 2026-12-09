/**
 * After an action removes the control that had focus (deleting the row you opened, settling up from a
 * dialog), keyboard and screen-reader users would otherwise land on <body> and start again from the
 * top. Put focus on the page's heading instead: it says where you are, and Tab continues from there.
 */
export function focusPageHeading() {
  requestAnimationFrame(() => {
    const heading = document.querySelector<HTMLElement>("#main-content h1") ?? document.getElementById("main-content");
    if (!heading) return;
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  });
}
