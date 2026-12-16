// UI properties are read from the element, not a second cached layout. Avoid
// invalidating filtered overlays when their exact presentation has not changed.
export function setStyle(node,property,value){
 if(node.style[property]!==value)node.style[property]=value;
}
export function setHidden(node,value){
 if(node.hidden!==value)node.hidden=value;
}
