// MathJax lit PACKAGE_VERSION, sinon il tente un require() absent du navigateur.
(globalThis as { PACKAGE_VERSION?: string }).PACKAGE_VERSION ??= "3.2.2";
