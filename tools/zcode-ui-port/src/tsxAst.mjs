import fs from 'node:fs';
import ts from 'typescript';

function expressionKind(node) {
  if (!node) return 'missing';
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return 'static-string';
  if (ts.isTemplateExpression(node)) return 'template-expression';
  if (ts.isIdentifier(node)) return 'identifier';
  if (ts.isCallExpression(node)) return 'call-expression';
  if (ts.isPropertyAccessExpression(node)) return 'property-access';
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return 'function';
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) return 'jsx';
  return ts.SyntaxKind[node.kind] ?? `kind-${node.kind}`;
}

function staticText(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}


function templateStaticParts(node) {
  if (!ts.isTemplateExpression(node)) return null;
  const parts = [node.head.text];
  for (const span of node.templateSpans) parts.push(span.literal.text);
  const text = parts.join(' ').replace(/\s+/g, ' ').trim();
  return text || null;
}


function mergeClassExtraction(target, part) {
  target.staticClasses.push(...part.staticClasses);
  target.conditionalClasses.push(...part.conditionalClasses);
  return target;
}

function literalClassKey(node) {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isIdentifier(node)) return node.text;
  return null;
}

function classExtraction(node, source) {
  const out = { staticClasses: [], conditionalClasses: [] };
  if (!node) return out;
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node) || ts.isTypeAssertionExpression(node)) return classExtraction(node.expression, source);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    out.staticClasses.push(node.text);
    return out;
  }
  if (ts.isTemplateExpression(node)) {
    const part = templateStaticParts(node);
    if (part) out.staticClasses.push(part);
    return out;
  }
  if (ts.isConditionalExpression(node)) {
    const whenTrue = classExtraction(node.whenTrue, source);
    const whenFalse = classExtraction(node.whenFalse, source);
    out.conditionalClasses.push({
      text: node.getText(source),
      condition: node.condition.getText(source),
      whenTrue: whenTrue.staticClasses,
      whenFalse: whenFalse.staticClasses,
    });
    out.conditionalClasses.push(...whenTrue.conditionalClasses, ...whenFalse.conditionalClasses);
    return out;
  }
  if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || node.operatorToken.kind === ts.SyntaxKind.BarBarToken)) {
    const right = classExtraction(node.right, source);
    if (right.staticClasses.length > 0) {
      out.conditionalClasses.push({
        text: node.getText(source),
        condition: node.left.getText(source),
        whenTrue: node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? right.staticClasses : [],
        whenFalse: node.operatorToken.kind === ts.SyntaxKind.BarBarToken ? right.staticClasses : [],
      });
    }
    out.conditionalClasses.push(...right.conditionalClasses);
    return out;
  }
  if (ts.isArrayLiteralExpression(node)) {
    for (const element of node.elements) mergeClassExtraction(out, classExtraction(element, source));
    return out;
  }
  if (ts.isObjectLiteralExpression(node)) {
    for (const prop of node.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const key = literalClassKey(prop.name);
      if (!key) continue;
      if (prop.initializer.kind === ts.SyntaxKind.TrueKeyword) {
        out.staticClasses.push(key);
      } else {
        out.conditionalClasses.push({ text: prop.getText(source), condition: prop.initializer.getText(source), whenTrue: [key], whenFalse: [] });
      }
      mergeClassExtraction(out, classExtraction(prop.initializer, source));
    }
    return out;
  }
  if (ts.isCallExpression(node)) {
    const isJoin = ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'join';
    if (isJoin) {
      mergeClassExtraction(out, classExtraction(node.expression.expression, source));
    }
    for (const arg of node.arguments) {
      if (!isJoin || !(ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) mergeClassExtraction(out, classExtraction(arg, source));
    }
  }
  return out;
}

function propValue(prop, source, file, unsupported) {
  if (!prop.initializer) return { kind: 'boolean-true', value: true };
  const init = prop.initializer;
  if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) return { kind: 'static-string', value: init.text };
  if (ts.isJsxExpression(init)) {
    const expr = init.expression;
    const text = staticText(expr);
    if (text != null) return { kind: 'static-string', value: text };
    if (expr && ts.isCallExpression(expr)) {
      const extraction = classExtraction(expr, source);
      return { kind: expressionKind(expr), text: expr.getText(source), staticClasses: extraction.staticClasses, conditionalClasses: extraction.conditionalClasses };
    }
    if (expr && ts.isTemplateExpression(expr)) {
      const part = templateStaticParts(expr);
      return { kind: expressionKind(expr), text: expr.getText(source), staticClasses: part ? [part] : [] };
    }
    if (expr && (ts.isConditionalExpression(expr) || ts.isBinaryExpression(expr))) {
      const extraction = classExtraction(expr, source);
      const jsx = expressionChild(expr, source, file, unsupported);
      return { kind: expressionKind(expr), text: expr.getText(source), staticClasses: extraction.staticClasses, conditionalClasses: extraction.conditionalClasses, jsx };
    }
    return { kind: expressionKind(expr), text: expr?.getText(source) ?? '' };
  }
  return { kind: expressionKind(init), text: init.getText(source) };
}

function jsxTagName(node) {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText();
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText();
  return 'Fragment';
}

function jsxProps(opening, source, file, unsupported) {
  const props = [];
  for (const prop of opening.attributes.properties) {
    if (ts.isJsxAttribute(prop)) {
      const name = prop.name.getText(source);
      props.push({ name, ...propValue(prop, source, file, unsupported), event: /^on[A-Z]/.test(name) });
    } else if (ts.isJsxSpreadAttribute(prop)) {
      props.push({ name: '...spread', kind: expressionKind(prop.expression), text: prop.expression.getText(source), event: false, spread: true });
    }
  }
  return props;
}

function expressionChild(expr, source, file, unsupported) {
  if (!expr) return null;
  if (ts.isAsExpression(expr) || ts.isParenthesizedExpression(expr) || ts.isTypeAssertionExpression(expr)) return expressionChild(expr.expression, source, file, unsupported);
  if (ts.isJsxElement(expr) || ts.isJsxSelfClosingElement(expr) || ts.isJsxFragment(expr)) {
    return { type: 'expression', expressionKind: 'jsx', text: expr.getText(source), child: jsxNode(expr, source, file, unsupported) };
  }
  if (ts.isConditionalExpression(expr)) {
    return {
      type: 'conditional',
      condition: expr.condition.getText(source),
      text: expr.getText(source),
      whenTrue: expressionChild(expr.whenTrue, source, file, unsupported),
      whenFalse: expressionChild(expr.whenFalse, source, file, unsupported),
    };
  }
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    return {
      type: 'conditional',
      condition: expr.left.getText(source),
      text: expr.getText(source),
      whenTrue: expressionChild(expr.right, source, file, unsupported),
      whenFalse: null,
    };
  }
  if (ts.isCallExpression(expr) && ts.isPropertyAccessExpression(expr.expression) && expr.expression.name.text === 'map' && expr.arguments.length > 0) {
    const callback = expr.arguments[0];
    if (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) {
      const item = ts.isBlock(callback.body)
        ? findReturnedJsx(callback.body, source, file, unsupported)
        : expressionChild(callback.body, source, file, unsupported);
      return {
        type: 'list',
        expression: expr.expression.expression.getText(source),
        text: expr.getText(source),
        item,
      };
    }
  }
  return null;
}

function jsxChild(child, source, file, unsupported) {
  if (ts.isJsxText(child)) {
    const text = child.getText(source).replace(/\s+/g, ' ').trim();
    return text ? { type: 'text', text } : null;
  }
  if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child) || ts.isJsxFragment(child)) return jsxNode(child, source, file, unsupported);
  if (ts.isJsxExpression(child)) {
    const expr = child.expression;
    if (!expr) return null;
    const text = staticText(expr);
    if (text != null) return { type: 'text', text };
    const structured = expressionChild(expr, source, file, unsupported);
    if (structured) return structured;
    unsupported.push({ file, node: 'jsx-expression', kind: expressionKind(expr), text: expr.getText(source).slice(0, 180) });
    return { type: 'expression', expressionKind: expressionKind(expr), text: expr.getText(source) };
  }
  return null;
}

function jsxNode(node, source, file, unsupported) {
  if (ts.isJsxFragment(node)) {
    return {
      type: 'element', tag: 'Fragment', intrinsic: true, props: [],
      children: node.children.map((c) => jsxChild(c, source, file, unsupported)).filter(Boolean),
    };
  }
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  const tag = jsxTagName(node);
  const props = jsxProps(opening, source, file, unsupported);
  for (const prop of props) {
    const staticClassesHandled = prop.name === 'className' && Array.isArray(prop.staticClasses) && prop.staticClasses.length > 0;
    if (!staticClassesHandled && prop.kind !== 'static-string' && prop.kind !== 'boolean-true') unsupported.push({ file, node: tag, prop: prop.name, kind: prop.kind, text: prop.text?.slice(0, 180) });
  }
  const children = ts.isJsxElement(node) ? node.children.map((c) => jsxChild(c, source, file, unsupported)).filter(Boolean) : [];
  return {
    type: 'element',
    tag,
    intrinsic: /^[a-z]/.test(tag),
    props,
    children,
    location: positionOf(source, node),
  };
}

function positionOf(source, node) {
  const pos = source.getLineAndCharacterOfPosition(node.getStart(source));
  return { line: pos.line + 1, column: pos.character + 1 };
}

function jsxFromReturnedExpression(expr, source, file, unsupported) {
  if (!expr) return null;
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isTypeAssertionExpression(expr)) return jsxFromReturnedExpression(expr.expression, source, file, unsupported);
  if (ts.isJsxElement(expr) || ts.isJsxSelfClosingElement(expr) || ts.isJsxFragment(expr)) return jsxNode(expr, source, file, unsupported);
  if (ts.isConditionalExpression(expr) || ts.isBinaryExpression(expr) || ts.isCallExpression(expr)) return expressionChild(expr, source, file, unsupported);
  return null;
}

function findAllReturnedJsx(body, source, file, unsupported) {
  const returns = [];
  const visit = (node, root = false) => {
    if (!root && (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node))) return;
    if (ts.isReturnStatement(node) && node.expression) returns.push(node);
    ts.forEachChild(node, (child) => visit(child, false));
  };
  if (body) visit(body, true);
  return returns.map((statement) => jsxFromReturnedExpression(statement.expression, source, file, unsupported)).filter(Boolean);
}

function findReturnedJsx(body, source, file, unsupported) {
  const roots = findAllReturnedJsx(body, source, file, unsupported);
  return roots.length > 0 ? roots[roots.length - 1] : null;
}

function componentFromFunction(node, source, file, unsupported) {
  const name = node.name?.text;
  if (!name || !/^[A-Z]/.test(name)) return null;
  const returnRoots = findAllReturnedJsx(node.body, source, file, unsupported);
  const root = returnRoots.length > 0 ? returnRoots[returnRoots.length - 1] : null;
  if (!root) return null;
  return { name, root, returnRoots, exported: Boolean(node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)), location: positionOf(source, node) };
}


function componentInitializer(node) {
  let init = node;
  while (init && ts.isCallExpression(init)) {
    const callee = init.expression.getText();
    if (!['memo', 'forwardRef', 'React.memo', 'React.forwardRef'].includes(callee)) break;
    init = init.arguments[0];
  }
  return init;
}

function componentFromVariable(node, source, file, unsupported) {
  if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || !/^[A-Z]/.test(node.name.text)) return null;
  const init = componentInitializer(node.initializer);
  if (!init || !(ts.isArrowFunction(init) || ts.isFunctionExpression(init))) return null;
  let root = null;
  if (ts.isArrowFunction(init)) root = jsxFromReturnedExpression(init.body, source, file, unsupported);
  const returnRoots = findAllReturnedJsx(init.body, source, file, unsupported);
  if (!root && returnRoots.length > 0) root = returnRoots[returnRoots.length - 1];
  if (!root) return null;
  return { name: node.name.text, root, returnRoots, exported: Boolean(node.parent?.parent?.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)), location: positionOf(source, node) };
}


function constValue(node, source) {
  if (!node) return undefined;
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node) || ts.isTypeAssertionExpression(node)) return constValue(node.expression, source);
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isArrayLiteralExpression(node)) {
    const values = [];
    for (const element of node.elements) {
      const value = constValue(element, source);
      if (value === undefined) return undefined;
      values.push(value);
    }
    return values;
  }
  if (ts.isPrefixUnaryExpression(node) && ts.isNumericLiteral(node.operand)) {
    if (node.operator === ts.SyntaxKind.MinusToken) return -Number(node.operand.text);
    if (node.operator === ts.SyntaxKind.PlusToken) return Number(node.operand.text);
  }
  return undefined;
}

function extractCva(node, source, file) {
  if (!ts.isVariableDeclaration(node) || !node.initializer || !ts.isCallExpression(node.initializer)) return null;
  if (node.initializer.expression.getText(source) !== 'cva') return null;
  const [base, config] = node.initializer.arguments;
  const variants = [];
  if (config && ts.isObjectLiteralExpression(config)) {
    const variantsProp = config.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText(source) === 'variants');
    if (variantsProp && ts.isObjectLiteralExpression(variantsProp.initializer)) {
      for (const group of variantsProp.initializer.properties) {
        if (!ts.isPropertyAssignment(group) || !ts.isObjectLiteralExpression(group.initializer)) continue;
        const groupName = group.name.getText(source).replace(/^['"]|['"]$/g, '');
        const values = {};
        for (const item of group.initializer.properties) {
          if (ts.isPropertyAssignment(item)) {
            const key = item.name.getText(source).replace(/^['"]|['"]$/g, '');
            const value = staticText(item.initializer);
            values[key] = value ?? item.initializer.getText(source);
          }
        }
        variants.push({ group: groupName, values });
      }
    }
  }
  return { name: node.name.getText(source), base: staticText(base) ?? base?.getText(source) ?? '', variants, location: positionOf(source, node) };
}


export function parseJsxReturnedExpression(expr, source, file, unsupported = []) {
  return jsxFromReturnedExpression(expr, source, file, unsupported);
}

export function createTsxSource(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

export function parseTsxFile(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const unsupported = [];
  const components = [];
  const cvaDefinitions = [];
  const jsxVariables = [];
  const constDeclarations = {};
  const visitTop = (node) => {
    if (ts.isFunctionDeclaration(node)) {
      const component = componentFromFunction(node, source, filePath, unsupported);
      if (component) components.push(component);
    }
    if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        const component = componentFromVariable(decl, source, filePath, unsupported);
        if (component) components.push(component);
        const cva = extractCva(decl, source, filePath);
        if (cva) cvaDefinitions.push(cva);
        const value = constValue(decl.initializer, source);
        if (ts.isIdentifier(decl.name) && value !== undefined) constDeclarations[decl.name.text] = value;
        const jsx = jsxFromReturnedExpression(decl.initializer, source, filePath, unsupported);
        if (jsx && ts.isIdentifier(decl.name)) jsxVariables.push({ name: decl.name.text, node: jsx, location: positionOf(source, decl) });
      }
    }
    ts.forEachChild(node, visitTop);
  };
  visitTop(source);
  return { file: filePath, components, cvaDefinitions, jsxVariables, constDeclarations, unsupported };
}
