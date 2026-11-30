export function AssistantEmptyState() {
  return (
    <div className="assistant-empty-state text-body-tertiary space-y-2 text-sm">
      <p>I can add a charging session, or change one shown in your sessions list.</p>
      <p>
        Try &ldquo;Charged 30 kWh at home last night&rdquo; or &ldquo;Make the Nov 14 session 40
        kWh&rdquo;.
      </p>
    </div>
  );
}
