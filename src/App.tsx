import { DemoPage } from "./dev/DemoPage.tsx";

export default function App() {
  if (new URLSearchParams(location.search).has("demo")) return <DemoPage />;
  return <h1>Prof IA</h1>;
}
