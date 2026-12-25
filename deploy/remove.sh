#!/bin/bash
# Takes the app offline and deletes everything that deploy.sh made in AWS. The Neon database stays.
set -euo pipefail
REGION=${AWS_REGION:-us-east-1}; ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
read -rp "Type REMOVE to take the demo offline: " SURE; [ "$SURE" = REMOVE ] || exit 0
aws cloudformation delete-stack --stack-name half-past-dental --region "$REGION"
aws cloudformation wait stack-delete-complete --stack-name half-past-dental --region "$REGION"
aws s3 rb "s3://half-past-dental-$ACCOUNT-$REGION" --force
