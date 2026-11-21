import {createRenderer,nextTick} from 'vue'
import {parse,NodeTypes,type TemplateChildNode} from '@vue/compiler-dom'
type Host = {
  type: string;
  text: string;
  props: Record<string, any>;
  children: Host[];
  parent?: Host;
  [key: string]: any;
};
function node(type: string, text = ""): Host {
  return {
    type,
    text,
    props: {},
    style: {},
    children: [],
    tagName: type.toUpperCase(),
    addEventListener() {},
    removeEventListener() {},
    getRootNode: () => ({ activeElement: null }),
    get options() {
      return this.children.filter((n: Host) => n.type === "option");
    },
  };
}
function insert(child: Host, parent: Host, anchor?: Host | null) {
  if (child.parent)
    child.parent.children.splice(child.parent.children.indexOf(child), 1);
  child.parent = parent;
  const index = anchor ? parent.children.indexOf(anchor) : -1;
  if (index < 0) parent.children.push(child);
  else parent.children.splice(index, 0, child);
}
function staticHost(ast: TemplateChildNode): Host {
  if (ast.type === NodeTypes.TEXT) return node("text", ast.content);
  if (ast.type === NodeTypes.COMMENT) return node("comment", ast.content);
  if (ast.type !== NodeTypes.ELEMENT)
    throw new Error("Unexpected dynamic node in static HTML");
  const result = node(ast.tag);
  for (const attribute of ast.props)
    if (attribute.type === NodeTypes.ATTRIBUTE)
      result.props[attribute.name] = attribute.value?.content ?? "";
  ast.children.forEach((child) => insert(staticHost(child), result));
  return result;
}
const renderer = createRenderer<Host, Host>({
  createElement: (type) => node(type),
  createText: (value) => node("text", value),
  createComment: (value) => node("comment", value),
  setText: (host, value) => {
    host.text = value;
  },
  setElementText: (host, value) => {
    host.text = value;
    host.children = [];
  },
  patchProp: (host, key, _old, value) => {
    host.props[key] = value;
  },
  insert,
  insertStaticContent(content, parent, anchor) {
    const children = parse(content).children.map(staticHost);
    if (!children.length) children.push(node("text"));
    children.forEach((child) => insert(child, parent, anchor));
    return [children[0]!, children.at(-1)!];
  },
  remove(host) {
    if (host.parent)
      host.parent.children.splice(host.parent.children.indexOf(host), 1);
  },
  parentNode: (host) => host.parent ?? null,
  nextSibling: (host) =>
    host.parent?.children[host.parent.children.indexOf(host) + 1] ?? null,
});
const text = (host: Host): string =>
  host.type === "comment" ? "" : host.text + host.children.map(text).join("");
const all = (host: Host): Host[] => [host, ...host.children.flatMap(all)];
async function flush() {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

export {node,renderer,all,text,flush}
