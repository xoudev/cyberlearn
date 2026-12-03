"use client";

import React from "react";
import { updatePathAction } from "../actions";
import { PathEditorForm } from "../../../_components/path-form/path-editor-form";
import type { AvailableLesson, PathData } from "../../../_components/path-form/types";

export function EditPathClient({
  path,
  coverPreview,
  currentLessons,
  availableLessons,
}: {
  path: PathData;
  /** The uploaded cover as a signed URL, for the field's preview. */
  coverPreview: string | null;
  currentLessons: AvailableLesson[];
  availableLessons: AvailableLesson[];
}): React.JSX.Element {
  const boundAction = updatePathAction.bind(null, path.id);
  return (
    <PathEditorForm
      mode="edit"
      action={boundAction}
      path={path}
      coverPreview={coverPreview}
      currentLessons={currentLessons}
      availableLessons={availableLessons}
    />
  );
}
