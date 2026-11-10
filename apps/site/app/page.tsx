import { HomePage } from "@portfolio/public-ui";
import { contactRows, identity, labels } from "./site-identity";

export default function Home() {
  return (
    <HomePage
      name={identity.name}
      professionalTitle={identity.professionalTitle}
      lede={identity.lede}
      contact={{ heading: labels.contact, rows: contactRows }}
    />
  );
}
