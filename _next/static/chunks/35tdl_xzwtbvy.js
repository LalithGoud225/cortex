(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,60371,(a,b,c)=>{"use strict";b.exports=function(a){let b;var c,d=a;if(!d)throw Error("Eventify cannot use falsy object as events subject");let e=["on","fire","off"];for(let a=0;a<e.length;++a)if(d.hasOwnProperty(e[a]))throw Error("Subject cannot be eventified, since it already has property '"+e[a]+"'");let f=(c=a,b=Object.create(null),{on:function(a,d,e){if("function"!=typeof d)throw Error("callback is expected to be a function");let f=b[a];return f||(f=b[a]=[]),f.push({callback:d,ctx:e}),c},off:function(a,d){if(typeof a>"u")return b=Object.create(null),c;if(b[a])if("function"!=typeof d)delete b[a];else{let c=b[a];for(let a=0;a<c.length;++a)c[a].callback===d&&c.splice(a,1)}return c},fire:function(a){let d,e=b[a];if(!e)return c;arguments.length>1&&(d=Array.prototype.slice.call(arguments,1));for(let a=0;a<e.length;++a){let b=e[a];b.callback.apply(b.ctx,d)}return c}});return a.on=f.on,a.off=f.off,a.fire=f.fire,a}},4359,function(a){a.n(a.i(58519))},16891,(a,b,c)=>{b.exports=function(b,c){if(!b)throw Error("Graph structure cannot be undefined");var f=(c&&c.createSimulator||a.r(58842))(c);if(Array.isArray(c))throw Error("Physics settings is expected to be an object");var g=b.version>19?function(a){var c=b.getLinks(a);return c?1+c.size/3:1}:function(a){var c=b.getLinks(a);return c?1+c.length/3:1};c&&"function"==typeof c.nodeMass&&(g=c.nodeMass);var h=new Map,i={},j=0,k=f.settings.springTransform||e;j=0,b.forEachNode(function(a){q(a.id),j+=1}),b.forEachLink(r),b.on("changed",p);var l=!1,m={step:function(){if(0===j)return n(!0),!0;var a=f.step();m.lastMove=a,m.fire("step");var b=a/j<=.01;return n(b),b},getNodePosition:function(a){return t(a).pos},setNodePosition:function(a){var b=t(a);b.setPosition.apply(b,Array.prototype.slice.call(arguments,1))},getLinkPosition:function(a){var b=i[a];if(b)return{from:b.from.pos,to:b.to.pos}},getGraphRect:function(){return f.getBBox()},forEachBody:o,pinNode:function(a,b){t(a.id).isPinned=!!b},isNodePinned:function(a){return t(a.id).isPinned},dispose:function(){b.off("changed",p),m.fire("disposed")},getBody:function(a){return h.get(a)},getSpring:function(a,c){var d;if(void 0===c)d="object"!=typeof a?a:a.id;else{var e=b.hasLink(a,c);if(!e)return;d=e.id}return i[d]},getForceVectorLength:function(){var a=0,b=0;return o(function(c){a+=Math.abs(c.force.x),b+=Math.abs(c.force.y)}),Math.sqrt(a*a+b*b)},simulator:f,graph:b,lastMove:0};return d(m),m;function n(a){var b;l!==a&&(l=a,b=a,m.fire("stable",b))}function o(a){h.forEach(a)}function p(a){for(var c=0;c<a.length;++c){var d=a[c];"add"===d.changeType?(d.node&&q(d.node.id),d.link&&r(d.link)):"remove"===d.changeType&&(d.node&&function(a){var b=a.id,c=h.get(b);c&&(h.delete(b),f.removeBody(c))}(d.node),d.link&&function(a){var c=i[a.id];if(c){var d=b.getNode(a.fromId),e=b.getNode(a.toId);d&&s(d.id),e&&s(e.id),delete i[a.id],f.removeSpring(c)}}(d.link))}j=b.getNodesCount()}function q(a){var c=h.get(a);if(!c){var d,e=b.getNode(a);if(!e)throw Error("initBody() was called with unknown node id");var g=e.position;if(!g){var i=function(a){var b=[];if(!a.links)return b;for(var c=Math.min(a.links.length,2),d=0;d<c;++d){var e=a.links[d],f=e.fromId!==a.id?h.get(e.fromId):h.get(e.toId);f&&f.pos&&b.push(f)}return b}(e);g=f.getBestNewBodyPosition(i)}(c=f.addBodyAt(g)).id=a,h.set(a,c),s(a),(d=e)&&(d.isPinned||d.data&&d.data.isPinned)&&(c.isPinned=!0)}}function r(a){s(a.fromId),s(a.toId);var b=h.get(a.fromId),c=h.get(a.toId),d=f.addSpring(b,c,a.length);k(a,d),i[a.id]=d}function s(a){var b=h.get(a);if(b.mass=g(a),Number.isNaN(b.mass))throw Error("Node mass should be a number")}function t(a){var b=h.get(a);return b||(q(a),b=h.get(a)),b}},b.exports.simulator=a.r(58842);var d=a.r(60371);function e(){}},55203,(a,b,c)=>{let d=a.r(75361);b.exports=function(a){return function(b,c){let e=c&&c.indent||0,f=c&&void 0!==c.join?c.join:"\n",g=Array(e+1).join(" "),h=[];for(let c=0;c<a;++c){let a=d(c),e=0===c?"":g;h.push(e+b.replace(/{var}/g,a))}return h.join(f)}}},6205,(a,b,c)=>{b.exports=function(a){return Function("bodies","settings","random",e(a))},b.exports.generateFunctionBody=e;let d=a.r(55203);function e(a){let b=d(a);return`
  var boundingBox = {
    ${b("min_{var}: 0, max_{var}: 0,",{indent:4})}
  };

  return {
    box: boundingBox,

    update: updateBoundingBox,

    reset: resetBoundingBox,

    getBestNewPosition: function (neighbors) {
      var ${b("base_{var} = 0",{join:", "})};

      if (neighbors.length) {
        for (var i = 0; i < neighbors.length; ++i) {
          let neighborPos = neighbors[i].pos;
          ${b("base_{var} += neighborPos.{var};",{indent:10})}
        }

        ${b("base_{var} /= neighbors.length;",{indent:8})}
      } else {
        ${b("base_{var} = (boundingBox.min_{var} + boundingBox.max_{var}) / 2;",{indent:8})}
      }

      var springLength = settings.springLength;
      return {
        ${b("{var}: base_{var} + (random.nextDouble() - 0.5) * springLength,",{indent:8})}
      };
    }
  };

  function updateBoundingBox() {
    var i = bodies.length;
    if (i === 0) return; // No bodies - no borders.

    ${b("var max_{var} = -Infinity;",{indent:4})}
    ${b("var min_{var} = Infinity;",{indent:4})}

    while(i--) {
      // this is O(n), it could be done faster with quadtree, if we check the root node bounds
      var bodyPos = bodies[i].pos;
      ${b("if (bodyPos.{var} < min_{var}) min_{var} = bodyPos.{var};",{indent:6})}
      ${b("if (bodyPos.{var} > max_{var}) max_{var} = bodyPos.{var};",{indent:6})}
    }

    ${b("boundingBox.min_{var} = min_{var};",{indent:4})}
    ${b("boundingBox.max_{var} = max_{var};",{indent:4})}
  }

  function resetBoundingBox() {
    ${b("boundingBox.min_{var} = boundingBox.max_{var} = 0;",{indent:4})}
  }
`}},68559,(a,b,c)=>{let d=a.r(55203);function e(a,b){return`
${g(a,b)}
${f(a)}
return {Body: Body, Vector: Vector};
`}function f(a){let b=d(a),c=b("{var}",{join:", "});return`
function Body(${c}) {
  this.isPinned = false;
  this.pos = new Vector(${c});
  this.force = new Vector();
  this.velocity = new Vector();
  this.mass = 1;

  this.springCount = 0;
  this.springLength = 0;
}

Body.prototype.reset = function() {
  this.force.reset();
  this.springCount = 0;
  this.springLength = 0;
}

Body.prototype.setPosition = function (${c}) {
  ${b("this.pos.{var} = {var} || 0;",{indent:2})}
};`}function g(a,b){let c=d(a),e="";b&&(e=`${c("\n   var v{var};\nObject.defineProperty(this, '{var}', {\n  set: function(v) { \n    if (!Number.isFinite(v)) throw new Error('Cannot set non-numbers to {var}');\n    v{var} = v; \n  },\n  get: function() { return v{var}; }\n});")}`);let f=c("{var}",{join:", "});return`function Vector(${f}) {
  ${e}
    if (typeof arguments[0] === 'object') {
      // could be another vector
      let v = arguments[0];
      ${c('if (!Number.isFinite(v.{var})) throw new Error("Expected value is not a finite number at Vector constructor ({var})");',{indent:4})}
      ${c("this.{var} = v.{var};",{indent:4})}
    } else {
      ${c('this.{var} = typeof {var} === "number" ? {var} : 0;',{indent:4})}
    }
  }
  
  Vector.prototype.reset = function () {
    ${c("this.{var} = ",{join:""})}0;
  };`}b.exports=function(a,b){let{Body:c}=Function(e(a,b))();return c},b.exports.generateCreateBodyFunctionBody=e,b.exports.getVectorCode=g,b.exports.getBodyCode=f},17469,(a,b,c)=>{let d=a.r(55203);function e(a){let b=d(a);return`
  if (!Number.isFinite(options.dragCoefficient)) throw new Error('dragCoefficient is not a finite number');

  return {
    update: function(body) {
      ${b("body.force.{var} -= options.dragCoefficient * body.velocity.{var};",{indent:6})}
    }
  };
`}b.exports=function(a){return Function("options",e(a))},b.exports.generateCreateDragForceFunctionBody=e},28051,(a,b,c)=>{let d=a.r(55203);function e(a){let b=d(a);return`
  if (!Number.isFinite(options.springCoefficient)) throw new Error('Spring coefficient is not a number');
  if (!Number.isFinite(options.springLength)) throw new Error('Spring length is not a number');

  return {
    /**
     * Updates forces acting on a spring
     */
    update: function (spring) {
      var body1 = spring.from;
      var body2 = spring.to;
      var length = spring.length < 0 ? options.springLength : spring.length;
      ${b("var d{var} = body2.pos.{var} - body1.pos.{var};",{indent:6})}
      var r = Math.sqrt(${b("d{var} * d{var}",{join:" + "})});

      if (r === 0) {
        ${b("d{var} = (random.nextDouble() - 0.5) / 50;",{indent:8})}
        r = Math.sqrt(${b("d{var} * d{var}",{join:" + "})});
      }

      var d = r - length;
      var coefficient = ((spring.coefficient > 0) ? spring.coefficient : options.springCoefficient) * d / r;

      ${b("body1.force.{var} += coefficient * d{var}",{indent:6})};
      body1.springCount += 1;
      body1.springLength += r;

      ${b("body2.force.{var} -= coefficient * d{var}",{indent:6})};
      body2.springCount += 1;
      body2.springLength += r;
    }
  };
`}b.exports=function(a){return Function("options","random",e(a))},b.exports.generateCreateSpringForceFunctionBody=e},58120,(a,b,c)=>{let d=a.r(55203);function e(a){let b=d(a);return`
  var length = bodies.length;
  if (length === 0) return 0;

  ${b("var d{var} = 0, t{var} = 0;",{indent:2})}

  for (var i = 0; i < length; ++i) {
    var body = bodies[i];
    if (body.isPinned) continue;

    if (adaptiveTimeStepWeight && body.springCount) {
      timeStep = (adaptiveTimeStepWeight * body.springLength/body.springCount);
    }

    var coeff = timeStep / body.mass;

    ${b("body.velocity.{var} += coeff * body.force.{var};",{indent:4})}
    ${b("var v{var} = body.velocity.{var};",{indent:4})}
    var v = Math.sqrt(${b("v{var} * v{var}",{join:" + "})});

    if (v > 1) {
      // We normalize it so that we move within timeStep range. 
      // for the case when v <= 1 - we let velocity to fade out.
      ${b("body.velocity.{var} = v{var} / v;",{indent:6})}
    }

    ${b("d{var} = timeStep * body.velocity.{var};",{indent:4})}

    ${b("body.pos.{var} += d{var};",{indent:4})}

    ${b("t{var} += Math.abs(d{var});",{indent:4})}
  }

  return (${b("t{var} * t{var}",{join:" + "})})/length;
`}b.exports=function(a){return Function("bodies","timeStep","adaptiveTimeStepWeight",e(a))},b.exports.generateIntegratorFunctionBody=e},70677,(a,b,c)=>{let d=a.r(55203),e=a.r(75361);function f(a){let b=d(a),c=Math.pow(2,a);return`
${k()}
${j(a)}
${g(a)}
${i(a)}
${h(a)}

function createQuadTree(options, random) {
  options = options || {};
  options.gravity = typeof options.gravity === 'number' ? options.gravity : -1;
  options.theta = typeof options.theta === 'number' ? options.theta : 0.8;

  var gravity = options.gravity;
  var updateQueue = [];
  var insertStack = new InsertStack();
  var theta = options.theta;

  var nodesCache = [];
  var currentInCache = 0;
  var root = newNode();

  return {
    insertBodies: insertBodies,

    /**
     * Gets root node if it is present
     */
    getRoot: function() {
      return root;
    },

    updateBodyForce: update,

    options: function(newOptions) {
      if (newOptions) {
        if (typeof newOptions.gravity === 'number') {
          gravity = newOptions.gravity;
        }
        if (typeof newOptions.theta === 'number') {
          theta = newOptions.theta;
        }

        return this;
      }

      return {
        gravity: gravity,
        theta: theta
      };
    }
  };

  function newNode() {
    // To avoid pressure on GC we reuse nodes.
    var node = nodesCache[currentInCache];
    if (node) {
${function(a){let b=[];for(let d=0;d<c;++d)b.push(`${a}quad${d} = null;`);return b.join("\n")}("      node.")}
      node.body = null;
      node.mass = ${b("node.mass_{var} = ",{join:""})}0;
      ${b("node.min_{var} = node.max_{var} = ",{join:""})}0;
    } else {
      node = new QuadNode();
      nodesCache[currentInCache] = node;
    }

    ++currentInCache;
    return node;
  }

  function update(sourceBody) {
    var queue = updateQueue;
    var v;
    ${b("var d{var};",{indent:4})}
    var r; 
    ${b("var f{var} = 0;",{indent:4})}
    var queueLength = 1;
    var shiftIdx = 0;
    var pushIdx = 1;

    queue[0] = root;

    while (queueLength) {
      var node = queue[shiftIdx];
      var body = node.body;

      queueLength -= 1;
      shiftIdx += 1;
      var differentBody = (body !== sourceBody);
      if (body && differentBody) {
        // If the current node is a leaf node (and it is not source body),
        // calculate the force exerted by the current node on body, and add this
        // amount to body's net force.
        ${b("d{var} = body.pos.{var} - sourceBody.pos.{var};",{indent:8})}
        r = Math.sqrt(${b("d{var} * d{var}",{join:" + "})});

        if (r === 0) {
          // Poor man's protection against zero distance.
          ${b("d{var} = (random.nextDouble() - 0.5) / 50;",{indent:10})}
          r = Math.sqrt(${b("d{var} * d{var}",{join:" + "})});
        }

        // This is standard gravitation force calculation but we divide
        // by r^3 to save two operations when normalizing force vector.
        v = gravity * body.mass * sourceBody.mass / (r * r * r);
        ${b("f{var} += v * d{var};",{indent:8})}
      } else if (differentBody) {
        // Otherwise, calculate the ratio s / r,  where s is the width of the region
        // represented by the internal node, and r is the distance between the body
        // and the node's center-of-mass
        ${b("d{var} = node.mass_{var} / node.mass - sourceBody.pos.{var};",{indent:8})}
        r = Math.sqrt(${b("d{var} * d{var}",{join:" + "})});

        if (r === 0) {
          // Sorry about code duplication. I don't want to create many functions
          // right away. Just want to see performance first.
          ${b("d{var} = (random.nextDouble() - 0.5) / 50;",{indent:10})}
          r = Math.sqrt(${b("d{var} * d{var}",{join:" + "})});
        }
        // If s / r < θ, treat this internal node as a single body, and calculate the
        // force it exerts on sourceBody, and add this amount to sourceBody's net force.
        if ((node.max_${e(0)} - node.min_${e(0)}) / r < theta) {
          // in the if statement above we consider node's width only
          // because the region was made into square during tree creation.
          // Thus there is no difference between using width or height.
          v = gravity * node.mass * sourceBody.mass / (r * r * r);
          ${b("f{var} += v * d{var};",{indent:10})}
        } else {
          // Otherwise, run the procedure recursively on each of the current node's children.

          // I intentionally unfolded this loop, to save several CPU cycles.
${function(){let a=Array(11).join(" "),b=[];for(let d=0;d<c;++d)b.push(a+`if (node.quad${d}) {`),b.push(a+`  queue[pushIdx] = node.quad${d};`),b.push(a+"  queueLength += 1;"),b.push(a+"  pushIdx += 1;"),b.push(a+"}");return b.join("\n")}()}
        }
      }
    }

    ${b("sourceBody.force.{var} += f{var};",{indent:4})}
  }

  function insertBodies(bodies) {
    ${b("var {var}min = Number.MAX_VALUE;",{indent:4})}
    ${b("var {var}max = Number.MIN_VALUE;",{indent:4})}
    var i = bodies.length;

    // To reduce quad tree depth we are looking for exact bounding box of all particles.
    while (i--) {
      var pos = bodies[i].pos;
      ${b("if (pos.{var} < {var}min) {var}min = pos.{var};",{indent:6})}
      ${b("if (pos.{var} > {var}max) {var}max = pos.{var};",{indent:6})}
    }

    // Makes the bounds square.
    var maxSideLength = -Infinity;
    ${b("if ({var}max - {var}min > maxSideLength) maxSideLength = {var}max - {var}min ;",{indent:4})}

    currentInCache = 0;
    root = newNode();
    ${b("root.min_{var} = {var}min;",{indent:4})}
    ${b("root.max_{var} = {var}min + maxSideLength;",{indent:4})}

    i = bodies.length - 1;
    if (i >= 0) {
      root.body = bodies[i];
    }
    while (i--) {
      insert(bodies[i], root);
    }
  }

  function insert(newBody) {
    insertStack.reset();
    insertStack.push(root, newBody);

    while (!insertStack.isEmpty()) {
      var stackItem = insertStack.pop();
      var node = stackItem.node;
      var body = stackItem.body;

      if (!node.body) {
        // This is internal node. Update the total mass of the node and center-of-mass.
        ${b("var {var} = body.pos.{var};",{indent:8})}
        node.mass += body.mass;
        ${b("node.mass_{var} += body.mass * {var};",{indent:8})}

        // Recursively insert the body in the appropriate quadrant.
        // But first find the appropriate quadrant.
        var quadIdx = 0; // Assume we are in the 0's quad.
        ${b("var min_{var} = node.min_{var};",{indent:8})}
        ${b("var max_{var} = (min_{var} + node.max_{var}) / 2;",{indent:8})}

${function(){let b=[],c=Array(9).join(" ");for(let d=0;d<a;++d)b.push(c+`if (${e(d)} > max_${e(d)}) {`),b.push(c+`  quadIdx = quadIdx + ${Math.pow(2,d)};`),b.push(c+`  min_${e(d)} = max_${e(d)};`),b.push(c+`  max_${e(d)} = node.max_${e(d)};`),b.push(c+"}");return b.join("\n")}()}

        var child = getChild(node, quadIdx);

        if (!child) {
          // The node is internal but this quadrant is not taken. Add
          // subnode to it.
          child = newNode();
          ${b("child.min_{var} = min_{var};",{indent:10})}
          ${b("child.max_{var} = max_{var};",{indent:10})}
          child.body = body;

          setChild(node, quadIdx, child);
        } else {
          // continue searching in this quadrant.
          insertStack.push(child, body);
        }
      } else {
        // We are trying to add to the leaf node.
        // We have to convert current leaf into internal node
        // and continue adding two nodes.
        var oldBody = node.body;
        node.body = null; // internal nodes do not cary bodies

        if (isSamePosition(oldBody.pos, body.pos)) {
          // Prevent infinite subdivision by bumping one node
          // anywhere in this quadrant
          var retriesCount = 3;
          do {
            var offset = random.nextDouble();
            ${b("var d{var} = (node.max_{var} - node.min_{var}) * offset;",{indent:12})}

            ${b("oldBody.pos.{var} = node.min_{var} + d{var};",{indent:12})}
            retriesCount -= 1;
            // Make sure we don't bump it out of the box. If we do, next iteration should fix it
          } while (retriesCount > 0 && isSamePosition(oldBody.pos, body.pos));

          if (retriesCount === 0 && isSamePosition(oldBody.pos, body.pos)) {
            // This is very bad, we ran out of precision.
            // if we do not return from the method we'll get into
            // infinite loop here. So we sacrifice correctness of layout, and keep the app running
            // Next layout iteration should get larger bounding box in the first step and fix this
            return;
          }
        }
        // Next iteration should subdivide node further.
        insertStack.push(node, oldBody);
        insertStack.push(node, body);
      }
    }
  }
}
return createQuadTree;

`}function g(a){let b=d(a);return`
  function isSamePosition(point1, point2) {
    ${b("var d{var} = Math.abs(point1.{var} - point2.{var});",{indent:2})}
  
    return ${b("d{var} < 1e-8",{join:" && "})};
  }  
`}function h(a){var b=Math.pow(2,a);return`
function setChild(node, idx, child) {
  ${function(){let a=[];for(let c=0;c<b;++c){let b=0===c?"  ":"  else ";a.push(`${b}if (idx === ${c}) node.quad${c} = child;`)}return a.join("\n")}()}
}`}function i(a){return`function getChild(node, idx) {
${function(){let b=[],c=Math.pow(2,a);for(let a=0;a<c;++a)b.push(`  if (idx === ${a}) return node.quad${a};`);return b.join("\n")}()}
  return null;
}`}function j(a){let b=d(a),c=Math.pow(2,a);return`
function QuadNode() {
  // body stored inside this node. In quad tree only leaf nodes (by construction)
  // contain bodies:
  this.body = null;

  // Child nodes are stored in quads. Each quad is presented by number:
  // 0 | 1
  // -----
  // 2 | 3
${function(a){let b=[];for(let d=0;d<c;++d)b.push(`${a}quad${d} = null;`);return b.join("\n")}("  this.")}

  // Total mass of current node
  this.mass = 0;

  // Center of mass coordinates
  ${b("this.mass_{var} = 0;",{indent:2})}

  // bounding box coordinates
  ${b("this.min_{var} = 0;",{indent:2})}
  ${b("this.max_{var} = 0;",{indent:2})}
}
`}function k(){return`
/**
 * Our implementation of QuadTree is non-recursive to avoid GC hit
 * This data structure represent stack of elements
 * which we are trying to insert into quad tree.
 */
function InsertStack () {
    this.stack = [];
    this.popIdx = 0;
}

InsertStack.prototype = {
    isEmpty: function() {
        return this.popIdx === 0;
    },
    push: function (node, body) {
        var item = this.stack[this.popIdx];
        if (!item) {
            // we are trying to avoid memory pressure: create new element
            // only when absolutely necessary
            this.stack[this.popIdx] = new InsertStackElement(node, body);
        } else {
            item.node = node;
            item.body = body;
        }
        ++this.popIdx;
    },
    pop: function () {
        if (this.popIdx > 0) {
            return this.stack[--this.popIdx];
        }
    },
    reset: function () {
        this.popIdx = 0;
    }
};

function InsertStackElement(node, body) {
    this.node = node; // QuadTree node
    this.body = body; // physical body which needs to be inserted to node
}
`}b.exports=function(a){return Function(f(a))()},b.exports.generateQuadTreeFunctionBody=f,b.exports.getInsertStackCode=k,b.exports.getQuadNodeCode=j,b.exports.isSamePosition=g,b.exports.getChildBodyCode=i,b.exports.setChildBodyCode=h},75361,(a,b,c)=>{b.exports=function(a){return 0===a?"x":1===a?"y":2===a?"z":"c"+(a+1)}},58842,(a,b,c)=>{b.exports=function(b){var c=a.r(2719),k=a.r(29554),l=a.r(60371);if(b){if(void 0!==b.springCoeff)throw Error("springCoeff was renamed to springCoefficient");if(void 0!==b.dragCoeff)throw Error("dragCoeff was renamed to dragCoefficient")}var m=j[(b=k(b,{springLength:10,springCoefficient:.8,gravity:-12,theta:.8,dragCoefficient:.9,timeStep:.5,adaptiveTimeStepWeight:0,dimensions:2,debug:!1})).dimensions];if(!m){var n=b.dimensions;m={Body:d(n,b.debug),createQuadTree:e(n),createBounds:f(n),createDragForce:g(n),createSpringForce:h(n),integrate:i(n)},j[n]=m}var o=m.Body,p=m.createQuadTree,q=m.createBounds,r=m.createDragForce,s=m.createSpringForce,t=m.integrate,u=a.r(28009).random(42),v=[],w=[],x=p(b,u),y=q(v,b,u),z=s(b,u),A=r(b),B=[],C=new Map,D=0;G("nbody",function(){if(0!==v.length){x.insertBodies(v);for(var a=v.length;a--;){var b=v[a];b.isPinned||(b.reset(),x.updateBodyForce(b),A.update(b))}}}),G("spring",function(){for(var a=w.length;a--;)z.update(w[a])});var E={bodies:v,quadTree:x,springs:w,settings:b,addForce:G,removeForce:function(a){var b=B.indexOf(C.get(a));b<0||(B.splice(b,1),C.delete(a))},getForces:function(){return C},step:function(){for(var a=0;a<B.length;++a)B[a](D);var c=t(v,b.timeStep,b.adaptiveTimeStepWeight);return D+=1,c},addBody:function(a){if(!a)throw Error("Body is required");return v.push(a),a},addBodyAt:function(a){if(!a)throw Error("Body position is required");var b=new o(a);return v.push(b),b},removeBody:function(a){if(a){var b=v.indexOf(a);if(!(b<0))return v.splice(b,1),0===v.length&&y.reset(),!0}},addSpring:function(a,b,d,e){if(!a||!b)throw Error("Cannot add null spring to force simulator");"number"!=typeof d&&(d=-1);var f=new c(a,b,d,e>=0?e:-1);return w.push(f),f},getTotalMovement:function(){return 0},removeSpring:function(a){if(a){var b=w.indexOf(a);if(b>-1)return w.splice(b,1),!0}},getBestNewBodyPosition:function(a){return y.getBestNewPosition(a)},getBBox:F,getBoundingBox:F,invalidateBBox:function(){console.warn("invalidateBBox() is deprecated, bounds always recomputed on `getBBox()` call")},gravity:function(a){return void 0!==a?(b.gravity=a,x.options({gravity:a}),this):b.gravity},theta:function(a){return void 0!==a?(b.theta=a,x.options({theta:a}),this):b.theta},random:u};return function(a,b){for(var c in a)!function(a,b,c){a.hasOwnProperty(c)&&"function"!=typeof b[c]&&(Number.isFinite(a[c])?b[c]=function(d){if(void 0!==d){if(!Number.isFinite(d))throw Error("Value of "+c+" should be a valid number.");return a[c]=d,b}return a[c]}:b[c]=function(d){return void 0!==d?(a[c]=d,b):a[c]})}(a,b,c)}(b,E),l(E),E;function F(){return y.update(),y.box}function G(a,b){if(C.has(a))throw Error("Force "+a+" is already added");C.set(a,b),B.push(b)}};var d=a.r(68559),e=a.r(70677),f=a.r(6205),g=a.r(17469),h=a.r(28051),i=a.r(58120),j={}},2719,(a,b,c)=>{b.exports=function(a,b,c,d){this.from=a,this.to=b,this.length=c,this.coefficient=d}},29554,(a,b,c)=>{b.exports=function a(b,c){var d;if(b||(b={}),c){for(d in c)if(c.hasOwnProperty(d)){var e=b.hasOwnProperty(d),f=typeof c[d];e&&typeof b[d]===f?"object"===f&&(b[d]=a(b[d],c[d])):b[d]=c[d]}}return b}},28009,(a,b,c)=>{function d(a){return new e("number"==typeof a?a:+new Date)}function e(a){this.seed=a}function f(a){return Math.sqrt(2*Math.PI/a)*Math.pow(1/Math.E*(a+1/(12*a-1/(10*a))),a)}function g(){var a=this.seed;return a=0xb55a4f09^(a=(a=(a=(a=0xc761c23c^(a=a+0x7ed55d16+(a<<12)|0)^a>>>19)+0x165667b1+(a<<5)|0)+0xd3a2646c^a<<9)+0xfd7046c5+(a<<3)|0)^a>>>16,this.seed=a,(0xfffffff&a)/0x10000000}b.exports=d,b.exports.random=d,b.exports.randomIterator=function(a,b){var c=b||d();if("function"!=typeof c.next)throw Error("customRandom does not match expected API: next() function is missing");return{forEach:function(b){var d,e,f;for(d=a.length-1;d>0;--d)f=a[e=c.next(d+1)],a[e]=a[d],a[d]=f,b(f);a.length&&b(a[0])},shuffle:function(){var b,d,e;for(b=a.length-1;b>0;--b)e=a[d=c.next(b+1)],a[d]=a[b],a[b]=e;return a}}},e.prototype.next=function(a){return Math.floor(this.nextDouble()*a)},e.prototype.nextDouble=g,e.prototype.uniform=g,e.prototype.gaussian=function(){var a,b,c;do a=(b=2*this.nextDouble()-1)*b+(c=2*this.nextDouble()-1)*c;while(a>=1||0===a)return b*Math.sqrt(-2*Math.log(a)/a)},e.prototype.random=g,e.prototype.levy=function(){var a=Math.pow(f(2.5)*Math.sin(1.5*Math.PI/2)/(1.5*f(1.25)*1.189207115002721),1/1.5);return this.gaussian()*a/Math.pow(Math.abs(this.gaussian()),1/1.5)}}]);