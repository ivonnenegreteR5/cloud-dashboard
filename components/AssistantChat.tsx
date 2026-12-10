//components/AssistantChat.tsx
"use client";

import {
  FormEvent,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

type Position = {
  x: number;
  y: number;
};

type DragState = {
  dragging: boolean;
  moved: boolean;
  pointerId: number | null;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
};

const INITIAL_MESSAGES: Message[] = [
  {
    role: "assistant",
    content:
      "Hola, Soy Ofelia, la asistente de Reportes analíticos. ¿En qué puedo ayudarte hoy?",
  },
];

const BUBBLE_STORAGE_KEY =
  "idlinensAssistantBubblePosition";

const PANEL_STORAGE_KEY =
  "idlinensAssistantPanelPosition";

const BUBBLE_WIDTH = 110;
const BUBBLE_HEIGHT = 125;

const PANEL_WIDTH = 380;
const PANEL_HEIGHT = 520;

const SCREEN_MARGIN = 16;

function clamp(
  value: number,
  min: number,
  max: number
) {
  return Math.min(
    Math.max(value, min),
    Math.max(min, max)
  );
}

function clampBubblePosition(
  position: Position
): Position {
  if (
    typeof window === "undefined"
  ) {
    return position;
  }

  const maxX =
    window.innerWidth -
    BUBBLE_WIDTH -
    SCREEN_MARGIN;

  const maxY =
    window.innerHeight -
    BUBBLE_HEIGHT -
    SCREEN_MARGIN;

  return {
    x: clamp(
      position.x,
      SCREEN_MARGIN,
      maxX
    ),
    y: clamp(
      position.y,
      SCREEN_MARGIN,
      maxY
    ),
  };
}

function getPanelDimensions() {
  if (
    typeof window === "undefined"
  ) {
    return {
      width: PANEL_WIDTH,
      height: PANEL_HEIGHT,
    };
  }

  return {
    width: Math.min(
      PANEL_WIDTH,
      window.innerWidth - 32
    ),
    height: Math.min(
      PANEL_HEIGHT,
      window.innerHeight * 0.7
    ),
  };
}

function clampPanelPosition(
  position: Position
): Position {
  if (
    typeof window === "undefined"
  ) {
    return position;
  }

  const {
    width,
    height,
  } = getPanelDimensions();

  const maxX =
    window.innerWidth -
    width -
    SCREEN_MARGIN;

  const maxY =
    window.innerHeight -
    height -
    SCREEN_MARGIN;

  return {
    x: clamp(
      position.x,
      SCREEN_MARGIN,
      maxX
    ),
    y: clamp(
      position.y,
      SCREEN_MARGIN,
      maxY
    ),
  };
}

function getDefaultBubblePosition(): Position {
  if (
    typeof window === "undefined"
  ) {
    return {
      x: 24,
      y: 24,
    };
  }

  return clampBubblePosition({
    x:
      window.innerWidth -
      BUBBLE_WIDTH -
      24,
    y:
      window.innerHeight -
      BUBBLE_HEIGHT -
      24,
  });
}

function getDefaultPanelPosition(
  bubblePosition: Position
): Position {
  if (
    typeof window === "undefined"
  ) {
    return {
      x: 24,
      y: 24,
    };
  }

  const {
    width,
    height,
  } = getPanelDimensions();

  /*
   * Intenta colocar el panel
   * arriba y hacia la izquierda
   * de la burbuja.
   */
  return clampPanelPosition({
    x:
      bubblePosition.x +
      BUBBLE_WIDTH -
      width,

    y:
      bubblePosition.y -
      height -
      12,
  });
}

function readStoredPosition(
  key: string
): Position | null {
  if (
    typeof window === "undefined"
  ) {
    return null;
  }

  try {
    const raw =
      window.localStorage.getItem(
        key
      );

    if (!raw) {
      return null;
    }

    const parsed =
      JSON.parse(raw);

    const x =
      Number(parsed?.x);

    const y =
      Number(parsed?.y);

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return null;
    }

    return {
      x,
      y,
    };
  } catch {
    return null;
  }
}

function savePosition(
  key: string,
  position: Position
) {
  if (
    typeof window === "undefined"
  ) {
    return;
  }

  try {
    window.localStorage.setItem(
      key,
      JSON.stringify(position)
    );
  } catch {
    // No hacemos nada si
    // localStorage no está disponible.
  }
}

export default function AssistantChat() {
  const [open, setOpen] =
    useState(false);

  const [question, setQuestion] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [messages, setMessages] =
    useState<Message[]>(
      INITIAL_MESSAGES
    );

  const [ready, setReady] =
    useState(false);

  const [
    bubblePosition,
    setBubblePosition,
  ] = useState<Position>({
    x: 24,
    y: 24,
  });

  const [
    panelPosition,
    setPanelPosition,
  ] = useState<Position>({
    x: 24,
    y: 24,
  });

  const bottomRef =
    useRef<HTMLDivElement | null>(
      null
    );

  const bubbleDragRef =
    useRef<DragState>({
      dragging: false,
      moved: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      offsetX: 0,
      offsetY: 0,
    });

  const panelDragRef =
    useRef<DragState>({
      dragging: false,
      moved: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      offsetX: 0,
      offsetY: 0,
    });

  /*
   * Cargar posiciones guardadas.
   */
  useEffect(() => {
    const defaultBubble =
      getDefaultBubblePosition();

    const savedBubble =
      readStoredPosition(
        BUBBLE_STORAGE_KEY
      );

    const nextBubble =
      clampBubblePosition(
        savedBubble ||
          defaultBubble
      );

    setBubblePosition(
      nextBubble
    );

    const savedPanel =
      readStoredPosition(
        PANEL_STORAGE_KEY
      );

    const nextPanel =
      clampPanelPosition(
        savedPanel ||
          getDefaultPanelPosition(
            nextBubble
          )
      );

    setPanelPosition(
      nextPanel
    );

    setReady(true);
  }, []);

  /*
   * Mantener robot y panel
   * dentro de la pantalla
   * cuando cambia el tamaño
   * de la ventana.
   */
  useEffect(() => {
    function handleResize() {
      setBubblePosition(
        (current) => {
          const next =
            clampBubblePosition(
              current
            );

          savePosition(
            BUBBLE_STORAGE_KEY,
            next
          );

          return next;
        }
      );

      setPanelPosition(
        (current) => {
          const next =
            clampPanelPosition(
              current
            );

          savePosition(
            PANEL_STORAGE_KEY,
            next
          );

          return next;
        }
      );
    }

    window.addEventListener(
      "resize",
      handleResize
    );

    return () => {
      window.removeEventListener(
        "resize",
        handleResize
      );
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  function closeChat() {
    setOpen(false);
    setQuestion("");
    setLoading(false);

    /*
     * Conservamos el comportamiento
     * que ya tenías:
     * al cerrar se reinicia el chat.
     */
    setMessages(
      INITIAL_MESSAGES
    );
  }

  function openChat() {
    /*
     * Si todavía no existe una
     * posición válida del panel,
     * la colocamos junto al robot.
     */
    setPanelPosition(
      (current) => {
        const next =
          clampPanelPosition(
            current
          );

        return next;
      }
    );

    setOpen(true);
  }

  function toggleChat() {
    if (open) {
      closeChat();
      return;
    }

    openChat();
  }

  /*
   * ==================================================
   * ARRASTRE DEL ROBOT
   * ==================================================
   */

  function handleBubblePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>
  ) {
    if (
      event.button !== 0
    ) {
      return;
    }

    const drag =
      bubbleDragRef.current;

    drag.dragging = true;
    drag.moved = false;
    drag.pointerId =
      event.pointerId;

    drag.startX =
      event.clientX;

    drag.startY =
      event.clientY;

    drag.offsetX =
      event.clientX -
      bubblePosition.x;

    drag.offsetY =
      event.clientY -
      bubblePosition.y;

    event.currentTarget.setPointerCapture(
      event.pointerId
    );
  }

  function handleBubblePointerMove(
    event: ReactPointerEvent<HTMLButtonElement>
  ) {
    const drag =
      bubbleDragRef.current;

    if (
      !drag.dragging ||
      drag.pointerId !==
        event.pointerId
    ) {
      return;
    }

    const distanceX =
      Math.abs(
        event.clientX -
          drag.startX
      );

    const distanceY =
      Math.abs(
        event.clientY -
          drag.startY
      );

    if (
      distanceX > 4 ||
      distanceY > 4
    ) {
      drag.moved = true;
    }

    const next =
      clampBubblePosition({
        x:
          event.clientX -
          drag.offsetX,

        y:
          event.clientY -
          drag.offsetY,
      });

    setBubblePosition(
      next
    );
  }

  function handleBubblePointerUp(
    event: ReactPointerEvent<HTMLButtonElement>
  ) {
    const drag =
      bubbleDragRef.current;

    if (
      !drag.dragging ||
      drag.pointerId !==
        event.pointerId
    ) {
      return;
    }

    drag.dragging = false;

    try {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    } catch {}

    savePosition(
      BUBBLE_STORAGE_KEY,
      bubblePosition
    );

    /*
     * Si no hubo desplazamiento,
     * fue un click normal.
     */
    if (!drag.moved) {
      toggleChat();
    }

    drag.pointerId =
      null;
  }

  function handleBubblePointerCancel(
    event: ReactPointerEvent<HTMLButtonElement>
  ) {
    const drag =
      bubbleDragRef.current;

    drag.dragging = false;
    drag.pointerId = null;

    savePosition(
      BUBBLE_STORAGE_KEY,
      bubblePosition
    );

    try {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    } catch {}
  }

  /*
   * ==================================================
   * ARRASTRE DEL PANEL
   * ==================================================
   */

  function handlePanelPointerDown(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    if (
      event.button !== 0
    ) {
      return;
    }

    const drag =
      panelDragRef.current;

    drag.dragging = true;
    drag.moved = false;
    drag.pointerId =
      event.pointerId;

    drag.startX =
      event.clientX;

    drag.startY =
      event.clientY;

    drag.offsetX =
      event.clientX -
      panelPosition.x;

    drag.offsetY =
      event.clientY -
      panelPosition.y;

    event.currentTarget.setPointerCapture(
      event.pointerId
    );
  }

  function handlePanelPointerMove(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    const drag =
      panelDragRef.current;

    if (
      !drag.dragging ||
      drag.pointerId !==
        event.pointerId
    ) {
      return;
    }

    const distanceX =
      Math.abs(
        event.clientX -
          drag.startX
      );

    const distanceY =
      Math.abs(
        event.clientY -
          drag.startY
      );

    if (
      distanceX > 2 ||
      distanceY > 2
    ) {
      drag.moved = true;
    }

    const next =
      clampPanelPosition({
        x:
          event.clientX -
          drag.offsetX,

        y:
          event.clientY -
          drag.offsetY,
      });

    setPanelPosition(
      next
    );
  }

  function handlePanelPointerUp(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    const drag =
      panelDragRef.current;

    if (
      drag.pointerId !==
      event.pointerId
    ) {
      return;
    }

    drag.dragging = false;
    drag.pointerId = null;

    savePosition(
      PANEL_STORAGE_KEY,
      panelPosition
    );

    try {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    } catch {}
  }

  function handlePanelPointerCancel(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    panelDragRef.current.dragging =
      false;

    panelDragRef.current.pointerId =
      null;

    savePosition(
      PANEL_STORAGE_KEY,
      panelPosition
    );

    try {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    } catch {}
  }

  /*
   * ==================================================
   * CHAT
   * ==================================================
   */

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const cleanQuestion =
      question.trim();

    if (
      !cleanQuestion ||
      loading
    ) {
      return;
    }

    setMessages(
      (current) => [
        ...current,
        {
          role: "user",
          content:
            cleanQuestion,
        },
      ]
    );

    setQuestion("");
    setLoading(true);

    try {
      const response =
        await fetch(
          "/api/assistant",
          {
            method:
              "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body:
              JSON.stringify({
                question:
                  cleanQuestion,
              }),
          }
        );

      const data =
        await response.json();

      if (
        !response.ok
      ) {
        throw new Error(
          data?.answer ||
            data?.detail ||
            "No fue posible obtener una respuesta."
        );
      }

      setMessages(
        (current) => [
          ...current,
          {
            role:
              "assistant",

            content:
              data.answer ||
              "No encontré una respuesta para esa consulta.",
          },
        ]
      );
    } catch (error) {
      console.error(
        "[AssistantChat] Error:",
        error
      );

      let errorMessage =
        "El asistente no está disponible en este momento. Intenta nuevamente en unos segundos.";

      if (
        error instanceof Error &&
        error.message
      ) {
        errorMessage =
          error.message;
      }

      setMessages(
        (current) => [
          ...current,
          {
            role:
              "assistant",

            content:
              errorMessage,
          },
        ]
      );
    } finally {
      setLoading(false);
    }
  }

  if (!ready) {
    return null;
  }

  const helpBubbleLeft =
    clamp(
      bubblePosition.x +
        BUBBLE_WIDTH / 2,
      130,
      typeof window !==
        "undefined"
        ? window.innerWidth -
            130
        : 130
    );

  const helpBubbleTop =
    Math.max(
      12,
      bubblePosition.y -
        50
    );

  return (
    <>
      {/* =========================
          PANEL DEL ASISTENTE
         ========================= */}

      {open && (
        <div
          style={{
            position:
              "fixed",

            left:
              panelPosition.x,

            top:
              panelPosition.y,

            width:
              PANEL_WIDTH,

            maxWidth:
              "calc(100vw - 32px)",

            height:
              PANEL_HEIGHT,

            maxHeight:
              "70vh",

            background:
              "#ffffff",

            border:
              "1px solid #e5e7eb",

            borderRadius:
              18,

            boxShadow:
              "0 20px 45px rgba(0, 0, 0, 0.18)",

            display:
              "flex",

            flexDirection:
              "column",

            overflow:
              "hidden",

            zIndex:
              9999,
          }}
        >
          {/* Encabezado arrastrable */}
          <div
            onPointerDown={
              handlePanelPointerDown
            }
            onPointerMove={
              handlePanelPointerMove
            }
            onPointerUp={
              handlePanelPointerUp
            }
            onPointerCancel={
              handlePanelPointerCancel
            }
            style={{
              padding:
                "16px 18px",

              borderBottom:
                "1px solid #e5e7eb",

              display:
                "flex",

              alignItems:
                "center",

              justifyContent:
                "space-between",

              background:
                "#111827",

              color:
                "#ffffff",

              cursor:
                "grab",

              touchAction:
                "none",

              userSelect:
                "none",
            }}
            title="Arrastra para mover el asistente"
          >
            <div
              style={{
                display:
                  "flex",

                alignItems:
                  "center",

                gap: 10,

                pointerEvents:
                  "none",
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,

                  borderRadius:
                    "50%",

                  background:
                    "#ffffff",

                  display:
                    "flex",

                  alignItems:
                    "center",

                  justifyContent:
                    "center",

                  overflow:
                    "hidden",
                }}
              >
                <img
                  src="/idlinens-assistant.png"
                  alt="Ofelia"
                  draggable={
                    false
                  }
                  style={{
                    width:
                      "100%",

                    height:
                      "100%",

                    objectFit:
                      "cover",
                  }}
                />
              </div>

              <div>
                <div
                  style={{
                    fontSize:
                      16,

                    fontWeight:
                      700,
                  }}
                >
                  Ofelia, asistente de Reportes analíticos
                </div>

                <div
                  style={{
                    fontSize:
                      12,

                    opacity:
                      0.8,

                    marginTop:
                      2,
                  }}
                >
                  Dashboard y aplicación Android
                </div>
              </div>
            </div>

            <button
              type="button"
              onPointerDown={(
                event
              ) =>
                event.stopPropagation()
              }
              onClick={
                closeChat
              }
              aria-label="Cerrar asistente"
              style={{
                border:
                  "none",

                background:
                  "transparent",

                color:
                  "#ffffff",

                cursor:
                  "pointer",

                fontSize:
                  24,

                lineHeight:
                  1,

                padding:
                  "4px 6px",

                borderRadius:
                  8,
              }}
            >
              ×
            </button>
          </div>

          {/* Mensajes */}
          <div
            style={{
              flex: 1,

              overflowY:
                "auto",

              padding:
                16,

              background:
                "#f9fafb",
            }}
          >
            {messages.map(
              (
                message,
                index
              ) => (
                <div
                  key={`${message.role}-${index}`}
                  style={{
                    display:
                      "flex",

                    justifyContent:
                      message.role ===
                      "user"
                        ? "flex-end"
                        : "flex-start",

                    marginBottom:
                      12,
                  }}
                >
                  <div
                    style={{
                      maxWidth:
                        "85%",

                      whiteSpace:
                        "pre-wrap",

                      lineHeight:
                        1.5,

                      fontSize:
                        14,

                      padding:
                        "10px 12px",

                      borderRadius:
                        message.role ===
                        "user"
                          ? "14px 14px 4px 14px"
                          : "14px 14px 14px 4px",

                      background:
                        message.role ===
                        "user"
                          ? "#111827"
                          : "#ffffff",

                      color:
                        message.role ===
                        "user"
                          ? "#ffffff"
                          : "#111827",

                      border:
                        message.role ===
                        "assistant"
                          ? "1px solid #e5e7eb"
                          : "none",

                      boxShadow:
                        message.role ===
                        "assistant"
                          ? "0 2px 8px rgba(0,0,0,0.05)"
                          : "none",
                    }}
                  >
                    {
                      message.content
                    }
                  </div>
                </div>
              )
            )}

            {loading && (
              <div
                style={{
                  display:
                    "flex",

                  justifyContent:
                    "flex-start",

                  marginBottom:
                    12,
                }}
              >
                <div
                  style={{
                    padding:
                      "10px 12px",

                    borderRadius:
                      "14px 14px 14px 4px",

                    background:
                      "#ffffff",

                    border:
                      "1px solid #e5e7eb",

                    color:
                      "#6b7280",

                    fontSize:
                      14,

                    display:
                      "flex",

                    alignItems:
                      "center",

                    gap: 8,
                  }}
                >
                  <span>
                    🤖
                  </span>

                  <span>
                    Pensando...
                  </span>
                </div>
              </div>
            )}

            <div
              ref={
                bottomRef
              }
            />
          </div>

          {/* Campo de texto */}
          <form
            onSubmit={
              handleSubmit
            }
            style={{
              padding:
                12,

              borderTop:
                "1px solid #e5e7eb",

              display:
                "flex",

              gap: 8,

              background:
                "#ffffff",
            }}
          >
            <input
              value={
                question
              }
              onChange={(
                event
              ) =>
                setQuestion(
                  event.target
                    .value
                )
              }
              placeholder="Escribe tu pregunta..."
              disabled={
                loading
              }
              style={{
                flex: 1,

                border:
                  "1px solid #d1d5db",

                borderRadius:
                  10,

                padding:
                  "10px 12px",

                outline:
                  "none",

                fontSize:
                  14,

                minWidth:
                  0,
              }}
            />

            <button
              type="submit"
              disabled={
                loading ||
                !question.trim()
              }
              style={{
                border:
                  "none",

                borderRadius:
                  10,

                padding:
                  "0 16px",

                cursor:
                  loading ||
                  !question.trim()
                    ? "not-allowed"
                    : "pointer",

                background:
                  loading ||
                  !question.trim()
                    ? "#9ca3af"
                    : "#111827",

                color:
                  "#ffffff",

                fontWeight:
                  600,
              }}
            >
              Enviar
            </button>
          </form>
        </div>
      )}

      {/* =========================
          BURBUJA DE AYUDA
         ========================= */}

      {!open && (
        <div
          style={{
            position:
              "fixed",

            left:
              helpBubbleLeft,

            top:
              helpBubbleTop,

            transform:
              "translateX(-50%)",

            background:
              "#ffffff",

            color:
              "#111827",

            border:
              "1px solid #e5e7eb",

            borderRadius:
              14,

            padding:
              "10px 14px",

            fontSize:
              13,

            fontWeight:
              600,

            boxShadow:
              "0 8px 20px rgba(0,0,0,0.12)",

            zIndex:
              9998,

            whiteSpace:
              "nowrap",

            pointerEvents:
              "none",
          }}
        >
          ¿Necesitas ayuda? Consúltame

          {/* Pico */}
          <div
            style={{
              position:
                "absolute",

              left:
                "50%",

              bottom:
                -8,

              width:
                16,

              height:
                16,

              background:
                "#ffffff",

              borderRight:
                "1px solid #e5e7eb",

              borderBottom:
                "1px solid #e5e7eb",

              transform:
                "translateX(-50%) rotate(45deg)",
            }}
          />
        </div>
      )}

      {/* =========================
          ROBOT ARRASTRABLE
         ========================= */}

      <button
        type="button"
        onPointerDown={
          handleBubblePointerDown
        }
        onPointerMove={
          handleBubblePointerMove
        }
        onPointerUp={
          handleBubblePointerUp
        }
        onPointerCancel={
          handleBubblePointerCancel
        }
        aria-label={
          open
            ? "Cerrar asistente de Reportes analíticos"
            : "Abrir asistente de Reportes analíticos"
        }
        title={
          open
            ? "Cerrar asistente"
            : "Arrastra para mover · clic para abrir"
        }
        style={{
          position:
            "fixed",

          left:
            bubblePosition.x,

          top:
            bubblePosition.y,

          width:
            BUBBLE_WIDTH,

          height:
            BUBBLE_HEIGHT,

          cursor:
            bubbleDragRef.current
              .dragging
              ? "grabbing"
              : "grab",

          zIndex:
            10000,

          fontSize:
            27,

          display:
            "flex",

          alignItems:
            "center",

          justifyContent:
            "center",

          transition:
            bubbleDragRef.current
              .dragging
              ? "none"
              : "transform 0.2s ease",

          touchAction:
            "none",

          userSelect:
            "none",

          border:
            "none",

          background:
            "transparent",

          padding:
            0,
        }}
      >
        {open ? (
          <div
            style={{
              width:
                52,

              height:
                52,

              borderRadius:
                "50%",

              display:
                "flex",

              alignItems:
                "center",

              justifyContent:
                "center",

              background:
                "#111827",

              color:
                "#ffffff",

              boxShadow:
                "0 8px 24px rgba(0,0,0,0.18)",

              fontSize:
                28,

              lineHeight:
                1,
            }}
          >
            ×
          </div>
        ) : (
          <img
            src="/idlinens-assistant.png"
            alt="Asistente de Reportes analíticos"
            draggable={
              false
            }
            style={{
              width:
                160,

              height:
                160,

              objectFit:
                "cover",

              borderRadius:
                "50%",

              pointerEvents:
                "none",

              userSelect:
                "none",
            }}
          />
        )}
      </button>
    </>
  );
}