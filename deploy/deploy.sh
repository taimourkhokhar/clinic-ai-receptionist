#!/bin/bash
# Run this in AWS CloudShell. It asks for the two secrets, puts the app online and prints the public link.
# Run it again with a new zip to update the app. Then just press Enter at the questions to keep the old secrets.
set -euo pipefail
cd "$(dirname "$0")"
STACK=half-past-dental
REGION=${AWS_REGION:-us-east-1}
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET="$STACK-$ACCOUNT-$REGION"
KEY="app-$(sha256sum app.zip | cut -c1-16).zip"

exists() { aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" >/dev/null 2>&1; }
settings=("CodeBucket=$BUCKET" "CodeKey=$KEY")

echo "What you type or paste next stays invisible. Press Enter after each one."
read -rsp "1) Database address from Neon: " DATABASE; echo
read -rsp "2) Gemini key: " GEMINI; echo
read -rp  "3) Email for a warning if costs reach 50 cents (or Enter to skip): " EMAIL
if [ -n "$DATABASE" ]; then
  case "$DATABASE" in postgres://*|postgresql://*) ;; *) echo "The database address starts with postgresql://. Please try again."; exit 1;; esac
  settings+=("DatabaseUrl=$DATABASE")
elif ! exists; then echo "The first time needs a database address."; exit 1; fi
[ -n "$GEMINI" ] && settings+=("GeminiKey=$GEMINI")
[ -n "$EMAIL" ] && settings+=("AlertEmail=$EMAIL")
# After AWS has verified the account for CloudFront: CLOUDFRONT=yes bash deploy.sh
[ "${CLOUDFRONT:-}" = yes ] && settings+=("UseCloudFront=yes" "DoorKey=$(openssl rand -hex 24)")

aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null || aws s3 mb "s3://$BUCKET" --region "$REGION"
aws s3 cp app.zip "s3://$BUCKET/$KEY" --region "$REGION" --only-show-errors
echo "Building. The first time takes about 5 minutes."
aws cloudformation deploy --stack-name "$STACK" --region "$REGION" --template-file template.yaml \
  --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset --parameter-overrides "${settings[@]}"
LINK=$(aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" --query "Stacks[0].Outputs[0].OutputValue" --output text)
echo "Checking the link..."
for _ in 1 2 3 4 5 6; do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 40 "${LINK%/}/api/calendar" || true)
  [ "$CODE" = 200 ] && break; sleep 10
done
if [ "$CODE" = 200 ]; then echo; echo "Your app is online: $LINK"; else echo "The link answers with $CODE. Copy this whole text to Claude. It has no secrets in it."; aws logs tail "/aws/lambda/$(aws cloudformation describe-stack-resource --stack-name "$STACK" --region "$REGION" --logical-resource-id App --query StackResourceDetail.PhysicalResourceId --output text)" --region "$REGION" --since 10m 2>/dev/null | sed -E 's#(postgres(ql)?://)[^ @]*@#\1***@#g' | tail -20; fi
