// SCSS Modules compile through the consuming Next.js app; this declaration lets
// the package's own `tsc --noEmit` type the class maps.
declare module "*.module.scss" {
  const classes: { readonly [className: string]: string };
  export default classes;
}
