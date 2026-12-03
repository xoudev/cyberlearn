"use client";

import React from "react";
import { createPathAction } from "../../_actions/path-actions";
import { PathEditorForm } from "../../_components/path-form/path-editor-form";
import type { AvailableLesson } from "../../_components/path-form/types";

export function NewPathClient({
  availableLessons,
  nextRefCode,
}: {
  availableLessons: AvailableLesson[];
  nextRefCode: string;
}): React.JSX.Element {
  return (
    <PathEditorForm
      mode="create"
      action={createPathAction}
      availableLessons={availableLessons}
      nextRefCode={nextRefCode}
    />
  );
}
