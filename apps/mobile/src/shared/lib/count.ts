/** 1998 as "1,998"; the phone's runtime has no number formats. */
export const countText = (n: number) =>
  String(n).replace(/\B(?=(\d{3})+$)/g, ',')
