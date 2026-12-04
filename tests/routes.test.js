import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";

const projectRoot = resolve(import.meta.dir, "..");

const routeContracts = [
  { file: "src/routes/index.tsx", id: "/", to: "/", sitemap: true },
  { file: "src/routes/problems.index.tsx", id: "/problems/", to: "/problems", sitemap: true },
  { file: "src/routes/problems.$problemId.tsx", id: "/problems/$problemId", to: "/problems/$problemId", sitemap: true },
  { file: "src/routes/check-idea.tsx", id: "/check-idea", to: "/check-idea", sitemap: true },
  { file: "src/routes/community.tsx", id: "/community", to: "/community", sitemap: true },
  { file: "src/routes/investors.tsx", id: "/investors", to: "/investors", sitemap: true },
  { file: "src/routes/opportunities.tsx", id: "/opportunities", to: "/opportunities", sitemap: true },
  { file: "src/routes/auth.tsx", id: "/auth", to: "/auth", sitemap: false },
  { file: "src/routes/_authenticated/account.tsx", id: "/_authenticated/account", to: "/account", sitemap: false },
  { file: "src/routes/_authenticated/admin.tsx", id: "/_authenticated/admin", to: "/admin", sitemap: false },
  { file: "src/routes/_authenticated/dashboard.tsx", id: "/_authenticated/dashboard", to: "/dashboard", sitemap: false },
  { file: "src/routes/_authenticated/submit-problem.tsx", id: "/_authenticated/submit-problem", to: "/submit-problem", sitemap: false },
  { file: "src/routes/_authenticated/submit-solution.tsx", id: "/_authenticated/submit-solution", to: "/submit-solution", sitemap: false },
  { file: "src/routes/_authenticated/assistant.index.tsx", id: "/_authenticated/assistant/", to: "/assistant", sitemap: false },
  { file: "src/routes/_authenticated/assistant.$threadId.tsx", id: "/_authenticated/assistant/$threadId", to: "/assistant/$threadId", sitemap: false },
  { file: "src/routes/api/assistant.$threadId.ts", id: "/api/assistant/$threadId", to: "/api/assistant/$threadId", sitemap: false },
];

const routeFactoryNames = new Set(["createFileRoute", "createRootRouteWithContext"]);

function parseSource(text, fileName) {
  return ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function getCalleeName(expression) {
  let current = expression;
  while (ts.isCallExpression(current)) current = current.expression;
  return ts.isIdentifier(current) ? current.text : undefined;
}

function getRouteOptions(sourceFile) {
  let options;

  function visit(node) {
    if (ts.isCallExpression(node) && routeFactoryNames.has(getCalleeName(node.expression))) {
      const candidate = node.arguments.find(ts.isObjectLiteralExpression);
      if (candidate) options = candidate;
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return options;
}

function getRouteId(sourceFile) {
  let routeId;

  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "createFileRoute" &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      routeId = node.arguments[0].text;
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return routeId;
}

function getProperty(object, name) {
  return object?.properties.find(
    (property) =>
      ts.isPropertyAssignment(property) &&
      ((ts.isIdentifier(property.name) && property.name.text === name) ||
        (ts.isStringLiteral(property.name) && property.name.text === name)),
  )?.initializer;
}

function getSitemapValue(sourceFile) {
  const options = getRouteOptions(sourceFile);
  const staticData = getProperty(options, "staticData");
  if (!staticData || !ts.isObjectLiteralExpression(staticData)) return undefined;

  const sitemap = getProperty(staticData, "sitemap");
  if (!sitemap) return undefined;
  if (sitemap.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (sitemap.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isStringLiteral(sitemap)) return sitemap.text;
  return undefined;
}

async function loadRouteSource(file) {
  const text = await readFile(resolve(projectRoot, file), "utf8");
  return parseSource(text, file);
}

function getGeneratedRouteTos(sourceFile) {
  const routeInterface = sourceFile.statements.find(
    (statement) => ts.isInterfaceDeclaration(statement) && statement.name.text === "FileRoutesByTo",
  );

  if (!routeInterface) return new Set();
  return new Set(
    routeInterface.members
      .filter((member) => ts.isPropertySignature(member) && member.name && ts.isStringLiteral(member.name))
      .map((member) => member.name.text),
  );
}

describe("SolveSphere route regression checks", () => {
  test("route IDs and sitemap visibility stay intentional", async () => {
    for (const route of routeContracts) {
      const sourceFile = await loadRouteSource(route.file);
      expect(getRouteId(sourceFile)).toBe(route.id);
      expect(getSitemapValue(sourceFile)).toBe(route.sitemap);
    }

    const root = await loadRouteSource("src/routes/__root.tsx");
    expect(getSitemapValue(root)).toBe(false);

    const authenticatedLayout = await loadRouteSource("src/routes/_authenticated/route.tsx");
    expect(getRouteId(authenticatedLayout)).toBe("/_authenticated");
    expect(getSitemapValue(authenticatedLayout)).toBe("exclude-subtree");
  });

  test("generated route types retain key navigation destinations", async () => {
    const generatedText = await readFile(resolve(projectRoot, "src/routeTree.gen.ts"), "utf8");
    const generatedRoutes = getGeneratedRouteTos(parseSource(generatedText, "src/routeTree.gen.ts"));

    for (const route of routeContracts) {
      expect(generatedRoutes.has(route.to)).toBe(true);
    }
  });

  test("authenticated pages remain client-gated behind sign-in", async () => {
    const sourceFile = await loadRouteSource("src/routes/_authenticated/route.tsx");
    const options = getRouteOptions(sourceFile);

    expect(getProperty(options, "ssr")?.kind).toBe(ts.SyntaxKind.FalseKeyword);
    expect(getProperty(options, "beforeLoad")).toBeDefined();
  });
});