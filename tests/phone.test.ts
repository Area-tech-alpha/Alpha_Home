import { test } from "node:test";
import assert from "node:assert/strict";
import { formatIncompletePhoneNumber, parseIncompletePhoneNumber } from "libphonenumber-js";
import { leadSchema } from "@/lib/validation";
import { leadSchema01lp } from "@/lib/validation-01lp";
import { leadSchemaLeadMagneticVsl, leadSchemaPizzaria } from "@/lib/validation-pizzaria";
import { leadSchemaPop } from "@/lib/validation-pop";

// Telefone de todos os forms: E.164 válido para o país, até 20 caracteres.
const schemas = { leadSchema, leadSchema01lp, leadSchemaPizzaria, leadSchemaLeadMagneticVsl, leadSchemaPop: leadSchemaPop.in };

for (const [name, schema] of Object.entries(schemas)) {
  const tel = schema.shape.telefone;
  test(`${name}: telefone válido (BR e outro DDI)`, () => {
    assert.ok(tel.safeParse("+5561999999999").success);
    assert.ok(tel.safeParse("+351912345678").success); // PT, 9 dígitos
  });
  test(`${name}: telefone com dígitos a mais ou a menos é inválido`, () => {
    assert.ok(!tel.safeParse("+5561996027742444444").success);
    assert.ok(!tel.safeParse("+556199602").success);
    assert.ok(!tel.safeParse("+3519123456789").success);
    assert.ok(!tel.safeParse("+55619999999999999999").success);
  });
}

// limitMaxLength do react-phone-number-input corta a entrada no tamanho máximo
// do país; o mesmo cálculo do libphonenumber: colar com espaços/traços funciona.
test("número colado com espaços e traços vira E.164", () => {
  const digits = parseIncompletePhoneNumber("(61) 99999-9999");
  assert.equal(digits, "61999999999");
  assert.equal(formatIncompletePhoneNumber(digits, "BR"), "(61) 99999-9999");
  assert.ok(leadSchema.shape.telefone.safeParse(`+55${digits}`).success);
});
