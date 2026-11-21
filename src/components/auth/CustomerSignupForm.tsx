import { useState } from "react";
import { passwordStrength } from "@/lib/auth-errors";
import { SignupPasswordField } from "./SignupPasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChevronLeft, ChevronRight, User, MapPin, Mail } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { PhoneInput, isValidCongoPhone } from "./PhoneInput";
import { NeighborhoodInput } from "@/components/NeighborhoodInput";

interface CustomerData {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  city: string;
  district: string;
  addressComplement: string;
}

interface CustomerSignupFormProps {
  onSubmit: (data: CustomerData) => void | Promise<void>;
  onBack: () => void | Promise<void>;
}

export function CustomerSignupForm({ onSubmit, onBack }: CustomerSignupFormProps) {
  const [step, setStep] = useState(1);
  const authMethod = "phone" as string;
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState<CustomerData>({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    city: "",
    district: "",
    addressComplement: "",
  });

  const [errors, setErrors] = useState<Partial<Record<keyof CustomerData, string>>>({});

  const validateStep1 = () => {
    const newErrors: Partial<Record<keyof CustomerData, string>> = {};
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
    
    if (!passwordStrength(formData.password).ok) newErrors.password = passwordStrength(formData.password).label || "Mot de passe requis";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep2 = () => {
    const newErrors: Partial<Record<keyof CustomerData, string>> = {};
    if (!formData.district.trim()) newErrors.district = "Le quartier est requis";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) { handleNext(); return; }
    if (submitting || !validateStep2()) return;
    setSubmitting(true);
    try { await onSubmit(formData); } finally { setSubmitting(false); }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          {step === 1 ? <><User className="w-4 h-4" /> Vos informations</> : <><MapPin className="w-4 h-4" /> Votre adresse</>}
        </span>
        <span>Étape {step}/2</span>
      </div>
      <Progress value={step * 50} className="h-2" />

      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset disabled={submitting} className="space-y-4">
        {step === 1 && (
          <div className="space-y-4">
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

            <SignupPasswordField value={formData.password} onChange={(password) => { setFormData({ ...formData, password }); setErrors((prev) => ({ ...prev, password: undefined })); }} error={errors.password} />

            <Button 
              type="button" 
              onClick={handleNext} 
              className="w-full h-12 rounded-xl"
            >
              Suivant <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <NeighborhoodInput
              value={formData.district}
              onChange={(value) => setFormData({ ...formData, district: value })}
              error={errors.district}
              label="Quartier"
              required
            />

            <div className="space-y-2">
              <Label>Complément d'adresse (optionnel)</Label>
              <Input 
                value={formData.addressComplement} 
                onChange={(e) => setFormData({ ...formData, addressComplement: e.target.value })} 
                placeholder="Rue, numéro, bâtiment..." 
                className="h-12 rounded-xl" 
              />
            </div>

            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={() => setStep(1)} className="flex-1 h-12 rounded-xl">
                <ChevronLeft className="w-4 h-4 mr-2" /> Retour
              </Button>
              <Button type="submit" className="flex-1 h-12 rounded-xl">
                Créer mon compte 🎉
              </Button>
            </div>
          </div>
        )}
        </fieldset>
      </form>
      <Button variant="ghost" onClick={onBack} className="w-full text-muted-foreground">
        <ChevronLeft className="w-4 h-4 mr-2" /> Retour à la connexion
      </Button>
    </div>
  );
}