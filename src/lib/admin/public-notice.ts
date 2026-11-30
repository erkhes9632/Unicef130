/**
 * Admin pages whose saves change the public site (lib/admin/revalidate.ts refreshes it within
 * seconds). Their success messages say so, so an admin knows the site follows on its own.
 */
const PUBLIC_SECTIONS =
  /^\/admin\/(?:news|events|gallery|members|impact|faq|pages|settings|recruitment|school-year)(?:\/|$)/;

export const PUBLIC_NOTICE = "Нийтийн сайт хэдэн секундэд шинэчлэгдэнэ.";

/** The extra line for a successful save on `pathname`, or undefined. */
export function publicNotice(pathname: string | null): string | undefined {
  return pathname && PUBLIC_SECTIONS.test(pathname) ? PUBLIC_NOTICE : undefined;
}
