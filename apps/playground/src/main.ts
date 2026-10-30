import "./style.css";
import { mountDemoA } from "./demo-a/index";
import { mountDemoB } from "./demos/color";
import { mountDemoD } from "./demos/morph";
import { mountDemoC } from "./demos/transform";
import { createRouter } from "./shared/router";

/**
 * The playground shell. Panels mount on first activation: a hidden panel has no
 * layout, and Demo A measures its track on mount.
 */
createRouter({
  a: mountDemoA,
  b: mountDemoB,
  c: mountDemoC,
  d: mountDemoD,
});
