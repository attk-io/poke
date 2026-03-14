import { createFileRoute } from '@tanstack/react-router';

function IndexPage() {
  return (
    <div className="flex items-center justify-center h-screen">
      <h1 className="text-xl font-bold">DevInspector</h1>
    </div>
  );
}

export const Route = createFileRoute('/')({
  component: IndexPage,
});
