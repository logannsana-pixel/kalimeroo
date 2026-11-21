import { useState } from "react";
import { passwordStrength } from "@/lib/auth-errors";
import { SignupPasswordField } from "./SignupPasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Upload, Store, User, MapPin, Image, Mail } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";
import { PhoneInput, isValidCongoPhone } from "./PhoneInput";

interface RestaurantData {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  restaurantName: string;
  cuisineType: string;
  city: string;
  district: string;
  address: string;
  description: string;
  logo?: File;
}

interface RestaurantSignupFormProps {
  onSubmit: (data: RestaurantData) => void | Promise<void>;
  onBack: () => void | Promise<void>;
}

const cuisineTypes = [
  "Congolaise", "Française", "Italienne", "Chinoise", "Fast-food",
  "Grillades", "Poisson", "Africaine", "Libanaise", "Japonaise",
  "Burger", "Pizza", "Mexicaine", "Indienne", "Végétarien", "Autre",
];

export function RestaurantSignupForm({ onSubmit, onBack }: RestaurantSignupFormProps) {
  const [step, setStep] = useState(1);
  const authMethod = "phone" as string;
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState<RestaurantData>({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    restaurantName: "",
    cuisineType: "",
    city: "",
    district: "",
    address: "",
    description: "",
  });

  const [errors, setErrors] = useState<Partial<Record<keyof RestaurantData, string>>>({});

  const validateStep1 = () => {
    const newErrors: Partial<Record<keyof RestaurantData, string>> = {};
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
    const newErrors: Partial<Record<keyof RestaurantData, string>> = {};
    if (!formData.restaurantName.trim()) newErrors.restaurantName = "Le nom du restaurant est requis";
    if (!formData.district.trim()) newErrors.district = "Le quartier est requis";
    if (!formData.address.trim()) newErrors.address = "L'adresse est requise";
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
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            {step === 1 ? <><User className="w-4 h-4" /> Informations du gérant</> : <><Store className="w-4 h-4" /> Informations du restaurant</>}
          </span>
          <span>Étape {step}/2</span>
        </div>
        <Progress value={step * 50} className="h-2" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <fieldset disabled={submitting} className="space-y-5">
        {step === 1 && (
          <div className="space-y-4">

            <div className="space-y-2">
              <Label htmlFor="fullName">Nom complet du gérant *</Label>
              <Input id="fullName" value={formData.fullName} onChange={(e) => setFormData({ ...formData, fullName: e.target.value })} placeholder="Jean-Claude Makaya" className="h-12 rounded-xl" />
              {errors.fullName && <p className="text-sm text-destructive">{errors.fullName}</p>}
            </div>

            <PhoneInput phone={formData.phone} onPhoneChange={(phone) => setFormData({ ...formData, phone })} error={errors.phone} />

            <SignupPasswordField value={formData.password} onChange={(password) => { setFormData({ ...formData, password }); setErrors((prev) => ({ ...prev, password: undefined })); }} error={errors.password} />

            <Button type="button" onClick={handleNext} className="w-full h-12 rounded-xl">
              Suivant <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">

            <div className="space-y-2">
              <Label htmlFor="restaurantName">Nom du restaurant *</Label>
              <Input id="restaurantName" value={formData.restaurantName} onChange={(e) => setFormData({ ...formData, restaurantName: e.target.value })} placeholder="Le Bon Goût" className="h-12 rounded-xl" />
              {errors.restaurantName && <p className="text-sm text-destructive">{errors.restaurantName}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="cuisineType">Type de cuisine (optionnel)</Label>
              <Select value={formData.cuisineType} onValueChange={(value) => setFormData({ ...formData, cuisineType: value })}>
                <SelectTrigger className="h-12 rounded-xl"><SelectValue placeholder="Sélectionnez le type de cuisine" /></SelectTrigger>
                <SelectContent>{cuisineTypes.map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
              </Select>
              {errors.cuisineType && <p className="text-sm text-destructive">{errors.cuisineType}</p>}
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1"><MapPin className="w-3 h-3" /> Quartier *</Label>
              <Input 
                value={formData.district} 
                onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                placeholder="Ex: Bacongo, Poto-Poto, Moungali..."
                className="h-12 rounded-xl"
              />
              {errors.district && <p className="text-sm text-destructive">{errors.district}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Adresse complète *</Label>
              <Input id="address" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} placeholder="Avenue, rue, numéro, repère..." className="h-12 rounded-xl" />
              {errors.address && <p className="text-sm text-destructive">{errors.address}</p>}
            </div>

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setStep(1)} className="flex-1 h-12 rounded-xl">
                <ChevronLeft className="w-4 h-4 mr-2" /> Retour
              </Button>
              <Button type="submit" className="flex-1 h-12 rounded-xl">
                Créer mon restaurant 🚀
              </Button>
            </div>
          </div>
        )}
        </fieldset>
      </form>

      <Button variant="ghost" onClick={onBack} className="w-full text-muted-foreground hover:text-foreground">
        <ChevronLeft className="w-4 h-4 mr-2" /> Retour à la connexion
      </Button>
    </div>
  );
}
