import { useState } from "react";
import { passwordStrength } from "@/lib/auth-errors";
import { SignupPasswordField } from "./SignupPasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, Bike, Car, Mail, MapPin } from "lucide-react";
import { PhoneInput, isValidCongoPhone } from "./PhoneInput";

interface DeliverySignupFormProps {
  onSubmit: (data: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    district: string;
    city: string;
    vehicleType: string;
    licenseNumber?: string;
  }) => void | Promise<void>;
  onBack: () => void | Promise<void>;
}

export function DeliverySignupForm({ onSubmit, onBack }: DeliverySignupFormProps) {
  const authMethod = "phone" as string;
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    district: "",
    city: "",
    vehicleType: "",
    licenseNumber: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const newErrors: Record<string, string> = {};
    if (!formData.fullName.trim()) newErrors.fullName = "Le nom est requis";
    
    if (authMethod === "email") {
      if (!formData.email.trim()) newErrors.email = "L'email est requis";
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        newErrors.email = "Email invalide";
      }
    } else {
      if (!formData.phone.trim()) newErrors.phone = "Le numéro est requis";
      else if (!isValidCongoPhone(formData.phone)) {
        newErrors.phone = "Numéro invalide (ex. 06 123 45 67 ou +33 6 12 34 56 78)";
      }
    }
    
    if (!formData.vehicleType) newErrors.vehicleType = "Le type de véhicule est requis";
    if (!passwordStrength(formData.password).ok) newErrors.password = passwordStrength(formData.password).label || "Mot de passe requis";

    
    setErrors(newErrors);
    
    if (Object.keys(newErrors).length === 0) {
      if (submitting) return;
      setSubmitting(true);
      try { await onSubmit(formData); } finally { setSubmitting(false); }
    }
  };

  return (
    <div className="space-y-5">
      <div className="text-center space-y-1">
        <h2 className="text-lg font-semibold">Devenir livreur</h2>
        <p className="text-sm text-muted-foreground">Gagnez de l'argent en livrant des repas</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset disabled={submitting} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="fullName">Nom complet *</Label>
          <Input
            id="fullName"
            value={formData.fullName}
            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
            placeholder="Jean-Claude Makaya"
            className="h-12 rounded-xl"
          />
          {errors.fullName && <p className="text-sm text-destructive">{errors.fullName}</p>}
        </div>

        <PhoneInput phone={formData.phone} onPhoneChange={(phone) => setFormData({ ...formData, phone })} error={errors.phone} />



        <div className="space-y-2">
          <Label>Type de véhicule *</Label>
          <Select
            value={formData.vehicleType}
            onValueChange={(value) => setFormData({ ...formData, vehicleType: value })}
          >
            <SelectTrigger className="h-12 rounded-xl">
              <SelectValue placeholder="Sélectionnez votre véhicule" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="moto">
                <div className="flex items-center gap-2">
                  <Bike className="w-4 h-4" />
                  Moto
                </div>
              </SelectItem>
              <SelectItem value="velo">
                <div className="flex items-center gap-2">
                  <Bike className="w-4 h-4" />
                  Vélo
                </div>
              </SelectItem>
              <SelectItem value="voiture">
                <div className="flex items-center gap-2">
                  <Car className="w-4 h-4" />
                  Voiture
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
          {errors.vehicleType && <p className="text-sm text-destructive">{errors.vehicleType}</p>}
        </div>

        <SignupPasswordField value={formData.password} onChange={(password) => { setFormData({ ...formData, password }); setErrors((prev) => ({ ...prev, password: "" })); }} error={errors.password} />

        <Button
          type="submit"
          className="w-full h-12 rounded-xl"
        >
          Devenir livreur 🚀
        </Button>
        </fieldset>
      </form>

      <Button variant="ghost" onClick={onBack} className="w-full text-muted-foreground">
        <ChevronLeft className="w-4 h-4 mr-2" /> Retour
      </Button>
    </div>
  );
}