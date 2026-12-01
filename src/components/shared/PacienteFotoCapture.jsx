import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Camera, Upload, Trash2, User, X, Check } from "lucide-react";
import { toast } from "sonner";

/**
 * Redimensiona e comprime qualquer imagem (File ou HTMLVideoElement) para
 * um Data URL JPEG leve (~20-40KB), ideal para salvar em PostgreSQL e exibir no Sentinela.
 */
function compressSourceToDataUrl(source, maxDim = 420, quality = 0.8) {
  const width = source.videoWidth || source.naturalWidth || source.width || 400;
  const height = source.videoHeight || source.naturalHeight || source.height || 400;

  let targetW = width;
  let targetH = height;
  if (width > height && width > maxDim) {
    targetW = maxDim;
    targetH = Math.round((height * maxDim) / width);
  } else if (height >= width && height > maxDim) {
    targetH = maxDim;
    targetW = Math.round((width * maxDim) / height);
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas.toDataURL("image/jpeg", quality);
}

export default function PacienteFotoCapture({
  value = "",
  onChange,
  compact = false,
  label = "Foto do Paciente (exibida no ZORION Sentinela)",
}) {
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleOpenCamera = async () => {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("Câmera não disponível neste dispositivo. Use o botão Enviar Foto.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err) {
      console.warn("Erro ao abrir câmera:", err);
      setCameraError("Não foi possível acessar a câmera. Verifique as permissões ou envie um arquivo.");
      toast.error("Não foi possível abrir a câmera.");
    }
  };

  const handleCapturePhoto = () => {
    if (!videoRef.current) return;
    try {
      const dataUrl = compressSourceToDataUrl(videoRef.current, 420, 0.82);
      onChange?.(dataUrl);
      stopCamera();
      toast.success("Foto capturada!");
    } catch {
      toast.error("Falha ao capturar foto da câmera.");
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Selecione um arquivo de imagem válido.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const dataUrl = compressSourceToDataUrl(img, 420, 0.82);
          onChange?.(dataUrl);
          toast.success("Foto anexada com sucesso!");
        } catch {
          toast.error("Erro ao processar a imagem.");
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
      {label && (
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          {label}
        </p>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        {/* Preview */}
        <div
          className={
            compact
              ? "w-16 h-16 rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0 shadow-xs"
              : "w-20 h-24 rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0 shadow-xs"
          }
        >
          {value ? (
            <img
              src={value}
              alt="Foto do paciente"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-slate-400">
              <User className="w-6 h-6" />
              <span className="text-[9px] font-semibold mt-0.5">Sem foto</span>
            </div>
          )}
        </div>

        {/* Botões */}
        <div className="flex-1 min-w-[180px] space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenCamera}
              className="h-8 text-xs font-semibold bg-white border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" />
              Tirar Foto
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 text-xs font-semibold bg-white border-slate-200 hover:bg-slate-100 gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              Enviar Arquivo
            </Button>

            {value && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange?.("")}
                className="h-8 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover
              </Button>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Usada na identificação visual da internação e no painel <strong>ZORION Sentinela</strong>.
          </p>

          {cameraError && (
            <p className="text-[11px] text-rose-600 font-medium">{cameraError}</p>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Preview da Webcam ao vivo */}
      {cameraOpen && (
        <div className="rounded-xl border border-blue-200 bg-slate-900 p-2.5 space-y-2">
          <div className="relative rounded-lg overflow-hidden bg-black aspect-video max-h-56 mx-auto flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={stopCamera}
              className="h-8 text-xs bg-white text-slate-700 gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleCapturePhoto}
              className="h-8 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Capturar Foto
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

