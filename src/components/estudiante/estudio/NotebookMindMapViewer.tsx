"use client";

import * as React from "react";
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  Layers,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { cn } from "cn";
import type {
  StudyMindMapNode,
  StudyMindMapPayload,
} from "@/lib/validators/study-zone";

export interface NotebookMindMapViewerProps {
  mindMap: StudyMindMapPayload;
  onAskNodeInChat: (nodeLabel: string) => void;
  onCreateFlashcardFromNode: (front: string, back: string) => void;
}

export function NotebookMindMapViewer({
  mindMap,
  onAskNodeInChat,
  onCreateFlashcardFromNode,
}: NotebookMindMapViewerProps) {
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(
    () => new Set(mindMap.branches.map((b) => b.id))
  );
  const [selectedNode, setSelectedNode] =
    React.useState<StudyMindMapNode | null>(mindMap.branches[0] ?? null);

  const toggleBranch = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Cabecera del mapa */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-muted px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-xl bg-[var(--fy-soft)] text-[var(--fy-mark)]">
            <GitBranch className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">
              {mindMap.rootTitle}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {mindMap.generatedBy === "ai"
                ? "Mapa conceptual generado con IA desde tus fuentes"
                : "Mapa estructurado localmente desde tus apuntes (sin conexión)"}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-card px-3 py-1 text-[11px] font-semibold text-muted-foreground">
          {mindMap.branches.length} ramas principales
        </span>
      </div>

      {/* Árbol interactivo estilo NotebookLM */}
      <div className="overflow-x-auto rounded-[18px] bg-muted/60 p-4 sm:p-5">
        <div className="flex min-w-[540px] items-start gap-6">
          {/* Nodo Raíz */}
          <div className="sticky top-4 flex shrink-0 items-center">
            <div className="siga-primary max-w-[190px] rounded-2xl px-4 py-3 text-center text-sm font-semibold text-white shadow-[var(--fy-shadow)]">
              {mindMap.rootTitle}
            </div>
            <div className="h-[2px] w-6 bg-border" />
          </div>

          {/* Ramas y Hojas */}
          <div className="flex flex-1 flex-col gap-3 border-l-2 border-border pl-5">
            {mindMap.branches.map((branch) => {
              const isOpen = expandedIds.has(branch.id);
              const isSelected = selectedNode?.id === branch.id;
              return (
                <div key={branch.id} className="flex items-start gap-4">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedNode(branch)}
                      className={cn(
                        "siga-focus max-w-[230px] rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold transition-colors shadow-[var(--fy-shadow)]",
                        isSelected
                          ? "bg-[var(--fy-soft)] text-[var(--fy-text)] ring-2 ring-[var(--fy-700)]"
                          : "bg-card text-foreground hover:bg-[var(--fy-soft)]"
                      )}
                    >
                      {branch.label}
                    </button>

                    {branch.children.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => toggleBranch(branch.id)}
                        aria-label={
                          isOpen ? "Ocultar subtemas" : "Expandir subtemas"
                        }
                        className="siga-focus grid size-7 shrink-0 place-items-center rounded-full bg-card text-muted-foreground shadow-[var(--fy-shadow)] hover:text-foreground"
                      >
                        {isOpen ? (
                          <ChevronDown className="size-3.5" />
                        ) : (
                          <ChevronRight className="size-3.5" />
                        )}
                      </button>
                    ) : null}
                  </div>

                  {isOpen && branch.children.length > 0 ? (
                    <div className="flex flex-1 flex-col gap-2 border-l border-border/80 pl-4">
                      {branch.children.map((leaf) => {
                        const leafSel = selectedNode?.id === leaf.id;
                        return (
                          <button
                            key={leaf.id}
                            type="button"
                            onClick={() => setSelectedNode(leaf)}
                            className={cn(
                              "siga-focus w-fit max-w-[280px] rounded-xl px-3 py-2 text-left text-xs transition-colors",
                              leafSel
                                ? "bg-[var(--fy-700)] font-semibold text-white"
                                : "bg-card font-medium text-foreground shadow-[var(--fy-shadow)] hover:bg-[var(--fy-soft)]"
                            )}
                          >
                            {leaf.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Inspector del nodo seleccionado */}
      {selectedNode ? (
        <div className="flex flex-col justify-between gap-3 rounded-[16px] bg-[var(--fy-soft)] p-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--fy-text)]">
              <Sparkles className="size-3" />
              Concepto seleccionado
            </span>
            <h4 className="mt-0.5 text-sm font-semibold text-foreground">
              {selectedNode.label}
            </h4>
            {selectedNode.summary ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {selectedNode.summary}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onAskNodeInChat(selectedNode.label)}
              className="siga-primary siga-focus inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white"
            >
              <MessageSquare className="size-3.5" />
              <span>Explicar en el Chat</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onCreateFlashcardFromNode(
                  `¿Qué es o en qué consiste "${selectedNode.label}"?`,
                  selectedNode.summary ||
                    `Concepto clave dentro de ${mindMap.rootTitle}.`
                )
              }
              className="siga-focus inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-4 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] hover:opacity-85"
            >
              <Layers className="size-3.5 text-[var(--fy-mark)]" />
              <span>Crear flashcard</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
